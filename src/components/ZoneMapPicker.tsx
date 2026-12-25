import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Camera,
  Check,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Layers,
  MapPin,
  Maximize2,
  Pentagon,
  RotateCw,
  RotateCcw,
  Satellite,
  Sparkles,
  Spline,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  ParkingEntity,
  ParkingSpace,
  ParkingZone,
  SpaceType,
  ZoneGpkgLayer,
} from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface BayMixCounts {
  standard: number;
  ev: number;
  pod: number;
  premium: number;
  loading: number;
}

export interface AbuDhabiSectorPreset {
  id: string;
  label: string;
  labelAr: string;
  areaName: string;
  areaCode: string;
  district: string;
  zoneName: string;
  suggestedCategory: ParkingZone['category'];
  lat: number;
  lng: number;
  address: string;
}

export const ABU_DHABI_PRESETS: AbuDhabiSectorPreset[] = [
  {
    id: 'reem',
    label: 'Al Reem Island',
    labelAr: 'جزيرة الريم',
    areaName: 'Al Reem Marina Precinct',
    areaCode: 'REEM-M1',
    district: 'Shams Abu Dhabi · Al Reem',
    zoneName: 'Marina Promenade Sector',
    suggestedCategory: 'EV & POD',
    lat: 24.4995,
    lng: 54.4052,
    address: 'Shams Marina Promenade, Al Reem Island',
  },
  {
    id: 'yas',
    label: 'Yas Bay',
    labelAr: 'ياس باي',
    areaName: 'Yas Bay Waterfront Precinct',
    areaCode: 'YAS-WB',
    district: 'Yas Island South',
    zoneName: 'Pier Plaza North Sector',
    suggestedCategory: 'Premium',
    lat: 24.4671,
    lng: 54.5994,
    address: 'Yas Bay Pier Plaza, Yas Island',
  },
  {
    id: 'saadiyat',
    label: 'Saadiyat',
    labelAr: 'السعديات',
    areaName: 'Saadiyat Cultural Precinct',
    areaCode: 'SAAD-01',
    district: 'Saadiyat Cultural District',
    zoneName: 'Museum Boulevard East',
    suggestedCategory: 'Premium',
    lat: 24.5338,
    lng: 54.4046,
    address: 'Jacques Chirac St, Saadiyat Island',
  },
  {
    id: 'maryah_n',
    label: 'Al Maryah',
    labelAr: 'المارية',
    areaName: 'Al Maryah North Plaza',
    areaCode: 'MARY-N2',
    district: 'Al Maryah Financial District',
    zoneName: 'North Promenade Bays',
    suggestedCategory: 'Commercial',
    lat: 24.5048,
    lng: 54.3895,
    address: 'Al Falah Promenade, Al Maryah Island',
  },
  {
    id: 'khalifa',
    label: 'Khalifa City',
    labelAr: 'مدينة خليفة',
    areaName: 'Khalifa City Hub',
    areaCode: 'KCA-HUB',
    district: 'Khalifa City Sector A',
    zoneName: 'Civic Avenue East',
    suggestedCategory: 'Standard',
    lat: 24.4208,
    lng: 54.5735,
    address: 'Street 12 Civic Hub, Khalifa City A',
  },
  {
    id: 'mussafah',
    label: 'Mussafah',
    labelAr: 'مصفح',
    areaName: 'Mussafah Fleet Yard',
    areaCode: 'MUSA-M14',
    district: 'Mussafah Industrial',
    zoneName: 'M-14 Logistics Bay',
    suggestedCategory: 'Commercial',
    lat: 24.3742,
    lng: 54.5138,
    address: 'M-14 Industrial Staging, Mussafah',
  },
];

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sLat = Math.sin(dLat / 2);
  const sLng = Math.sin(dLng / 2);
  const h =
    sLat * sLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sLng * sLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computePolygonAreaSqm(poly: LatLngPoint[]): number {
  if (poly.length < 3) return 0;
  const refLat = poly.reduce((acc, p) => acc + p.lat, 0) / poly.length;
  const metersPerLat = 111132.92;
  const metersPerLng = 111412.84 * Math.cos((refLat * Math.PI) / 180);

  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    const x1 = p1.lng * metersPerLng;
    const y1 = p1.lat * metersPerLat;
    const x2 = p2.lng * metersPerLng;
    const y2 = p2.lat * metersPerLat;
    area += x1 * y2 - x2 * y1;
  }
  return Math.round(Math.abs(area) / 2);
}

export function computePolygonPerimeterMeters(poly: LatLngPoint[]): number {
  if (poly.length < 2) return 0;
  let total = 0;
  const count = poly.length >= 3 ? poly.length : poly.length - 1;
  for (let i = 0; i < count; i++) {
    total += haversineMeters(poly[i], poly[(i + 1) % poly.length]);
  }
  return Math.round(total);
}

export function isPointInPolygon(pt: LatLngPoint, poly: LatLngPoint[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].lng;
    const yi = poly[i].lat;
    const xj = poly[j].lng;
    const yj = poly[j].lat;
    const intersect =
      yi > pt.lat !== yj > pt.lat &&
      pt.lng < ((xj - xi) * (pt.lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function buildAutoFootprint(
  center: LatLngPoint,
  bayCount: number,
  angleDeg = 0
): LatLngPoint[] {
  // Proportional parking parcel (~34 m²/bay inclusive of drive aisle, min 680 m²)
  const targetArea = Math.max(680, bayCount * 34);
  const aspect = 1.45;
  const halfHeightM = Math.sqrt(targetArea / aspect) / 2;
  const halfWidthM = halfHeightM * aspect;

  const metersPerLat = 111132.92;
  const metersPerLng = Math.max(40000, 111412.84 * Math.cos((center.lat * Math.PI) / 180));
  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  const cornersMeters: Array<[number, number]> = [
    [-halfWidthM, halfHeightM],
    [halfWidthM, halfHeightM],
    [halfWidthM, -halfHeightM],
    [-halfWidthM, -halfHeightM],
  ];

  return cornersMeters.map(([mx, my]) => {
    const rx = mx * cosA - my * sinA;
    const ry = mx * sinA + my * cosA;
    return {
      lat: +(center.lat + ry / metersPerLat).toFixed(6),
      lng: +(center.lng + rx / metersPerLng).toFixed(6),
    };
  });
}

const BAY_DOT_COLORS: Record<keyof BayMixCounts, string> = {
  standard: '#475569',
  ev: '#10B981',
  pod: '#6366F1',
  premium: '#0284C7',
  loading: '#F59E0B',
};

function buildBayTypeQueue(bayMix?: BayMixCounts, fallbackCount = 12): Array<keyof BayMixCounts> {
  if (!bayMix) {
    return Array.from({ length: fallbackCount }, () => 'standard');
  }
  return [
    ...Array.from({ length: bayMix.premium }, () => 'premium' as const),
    ...Array.from({ length: bayMix.ev }, () => 'ev' as const),
    ...Array.from({ length: bayMix.pod }, () => 'pod' as const),
    ...Array.from({ length: bayMix.loading }, () => 'loading' as const),
    ...Array.from({ length: bayMix.standard }, () => 'standard' as const),
  ];
}

function distributeBaysInPolygon(
  polygon: LatLngPoint[],
  center: LatLngPoint,
  bayCount: number,
  bayMix?: BayMixCounts
): Array<{ lat: number; lng: number; type: keyof BayMixCounts; polygon?: LatLngPoint[] }> {
  const queue = buildBayTypeQueue(bayMix, bayCount).slice(0, 60);
  if (queue.length === 0) return [];

  if (polygon.length < 3) {
    const cols = Math.max(2, Math.ceil(Math.sqrt(queue.length)));
    return queue.map((t, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      return {
        lat: +(center.lat + (r - Math.floor(queue.length / cols) / 2) * 0.00008).toFixed(6),
        lng: +(center.lng + (c - (cols - 1) / 2) * 0.000095).toFixed(6),
        type: t,
      };
    });
  }

  // Convert polygon to local meters around centroid
  const originLat = polygon.reduce((s, p) => s + p.lat, 0) / polygon.length;
  const originLng = polygon.reduce((s, p) => s + p.lng, 0) / polygon.length;
  const mPerLat = 111320;
  const mPerLng = 111320 * Math.cos((originLat * Math.PI) / 180);

  const localPoly = polygon.map((p) => ({
    x: (p.lng - originLng) * mPerLng,
    y: (p.lat - originLat) * mPerLat,
  }));

  // Find longest polygon edge to align parking rows EXACTLY with the drawn parking lane
  let longestLen = 0;
  let edgeAngle = 0;
  for (let i = 0; i < localPoly.length; i++) {
    const a = localPoly[i];
    const b = localPoly[(i + 1) % localPoly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len > longestLen) {
      longestLen = len;
      edgeAngle = Math.atan2(dy, dx);
    }
  }

  const cosT = Math.cos(-edgeAngle);
  const sinT = Math.sin(-edgeAngle);
  const cosB = Math.cos(edgeAngle);
  const sinB = Math.sin(edgeAngle);

  const toUV = (p: { x: number; y: number }) => ({
    u: p.x * cosT - p.y * sinT,
    v: p.x * sinT + p.y * cosT,
  });
  const toLatLng = (u: number, v: number): LatLngPoint => {
    const x = u * cosB - v * sinB;
    const y = u * sinB + v * cosB;
    return {
      lat: +(originLat + y / mPerLat).toFixed(6),
      lng: +(originLng + x / mPerLng).toFixed(6),
    };
  };

  const uvPoly = localPoly.map(toUV);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of uvPoly) {
    if (p.u < minU) minU = p.u;
    if (p.u > maxU) maxU = p.u;
    if (p.v < minV) minV = p.v;
    if (p.v > maxV) maxV = p.v;
  }

  const spanU = Math.max(4, maxU - minU);
  const spanV = Math.max(3, maxV - minV);

  // Pick row count along the width (V) based on real lane geometry
  const rowCount = spanV < 7.5 ? 1 : spanV < 17.5 ? 2 : Math.max(2, Math.min(4, Math.floor(spanV / 6.5)));
  const colsPerRow = Math.max(1, Math.ceil(queue.length / rowCount));
  const bayW = Math.min(2.6, Math.max(2.0, (spanU / Math.max(1, colsPerRow)) * 0.88));
  const bayH = Math.min(5.0, Math.max(3.2, (spanV / rowCount) * 0.78));

  const candidates: Array<{ u: number; v: number }> = [];
  for (let r = 0; r < rowCount; r++) {
    const vPos =
      rowCount === 1
        ? (minV + maxV) / 2
        : minV + ((r + 0.5) / rowCount) * spanV;
    const padU = Math.min(bayW * 0.55, spanU * 0.08);
    const usableU = Math.max(1, spanU - padU * 2);
    for (let c = 0; c < colsPerRow; c++) {
      const uPos =
        colsPerRow === 1
          ? (minU + maxU) / 2
          : minU + padU + (c / (colsPerRow - 1)) * usableU;
      const centerPt = toLatLng(uPos, vPos);
      if (isPointInPolygon(centerPt, polygon)) {
        candidates.push({ u: uPos, v: vPos });
      }
    }
  }

  // Fallback to evenly spaced interior points if tight polygon clipped edges
  if (candidates.length === 0) {
    for (let i = 0; i < queue.length; i++) {
      const u = minU + ((i + 0.5) / queue.length) * spanU;
      candidates.push({ u, v: (minV + maxV) / 2 });
    }
  }

  const takeCount = Math.min(queue.length, candidates.length);
  const result: Array<{ lat: number; lng: number; type: keyof BayMixCounts; polygon?: LatLngPoint[] }> = [];
  for (let i = 0; i < takeCount; i++) {
    const { u, v } = candidates[i];
    const centerPt = toLatLng(u, v);
    const hw = bayW / 2;
    const hh = bayH / 2;
    const rectPoly = [
      toLatLng(u - hw, v - hh),
      toLatLng(u + hw, v - hh),
      toLatLng(u + hw, v + hh),
      toLatLng(u - hw, v + hh),
    ];
    result.push({
      lat: centerPt.lat,
      lng: centerPt.lng,
      type: queue[i],
      polygon: rectPoly,
    });
  }
  return result;
}

function buildGoogleTileUrl(isAr: boolean, mode: 'map' | 'sat' = 'map'): string {
  const googleLang = isAr ? 'ar' : 'en';
  const lyrs = mode === 'sat' ? 'y' : 'm';
  return `https://mt{s}.google.com/vt/lyrs=${lyrs}&x={x}&y={y}&z={z}&hl=${googleLang}&scale=2`;
}

function buildParkingSlotRect(
  lat: number,
  lng: number,
  angleDeg = 0,
  widthM = 2.6,
  lengthM = 5.2
): [number, number][] {
  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const hw = widthM / 2;
  const hl = lengthM / 2;
  const corners: [number, number][] = [
    [-hw, -hl],
    [hw, -hl],
    [hw, hl],
    [-hw, hl],
  ];
  return corners.map(([x, y]) => {
    const rx = x * cosA - y * sinA;
    const ry = x * sinA + y * cosA;
    return [lat + ry / metersPerDegLat, lng + rx / metersPerDegLng];
  });
}

function deriveZoneEdgeAngleDeg(poly?: LatLngPoint[]): number {
  if (!poly || poly.length < 2) return 0;
  let bestLen = 0;
  let bestAngle = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const cosLat = Math.cos(((a.lat + b.lat) * Math.PI) / 360);
    const dx = (b.lng - a.lng) * 111320 * cosLat;
    const dy = (b.lat - a.lat) * 111320;
    const len = Math.hypot(dx, dy);
    if (len > bestLen) {
      bestLen = len;
      bestAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
    }
  }
  return bestAngle;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface ImportedSiteSlot {
  code: string;
  hasExplicitCode?: boolean;
  type: SpaceType;
  lat: number;
  lng: number;
  polygon?: LatLngPoint[];
  confidence?: number;
}

export interface GpkgVectorFeature {
  kind: 'polygon' | 'polyline' | 'point';
  coords: LatLngPoint[];
  label?: string;
  props?: Record<string, string | number | boolean>;
}

export interface GpkgMapLayer {
  tableName: string;
  geometryType: string;
  featureCount: number;
  srsId: number;
  crsLabel: string;
  role: 'boundary' | 'slots' | 'cameras' | 'aisles' | 'mixed';
  colorHex: string;
  columns: string[];
  features: GpkgVectorFeature[];
}

interface ZoneMapPickerProps {
  zones: ParkingZone[];
  entities: ParkingEntity[];
  pickedCenter: LatLngPoint | null;
  pickedPolygon: LatLngPoint[];
  parcelMode: 'auto' | 'custom';
  parcelAngle: number;
  onChangeParcelMode: (mode: 'auto' | 'custom') => void;
  onRotateParcel: () => void;
  onChangeCenter: (center: LatLngPoint, preset?: AbuDhabiSectorPreset) => void;
  onChangePolygon: (polygon: LatLngPoint[]) => void;
  plannedBayCount: number;
  bayMix?: BayMixCounts;
  importedSlots?: ImportedSiteSlot[];
  gpkgLayers?: GpkgMapLayer[];
  hiddenLayerNames?: string[];
  focusLayerRequest?: { tableName: string; nonce: number } | null;
  slotDrawEnabled?: boolean;
  onToggleSlotDraw?: () => void;
  onDrawSlotClick?: (pt: LatLngPoint) => void;
  entityColorHex?: string;
  lang?: Language;
}

export function ZoneMapPicker({
  zones,
  entities,
  pickedCenter,
  pickedPolygon,
  parcelMode,
  parcelAngle,
  onChangeParcelMode,
  onRotateParcel,
  onChangeCenter,
  onChangePolygon,
  plannedBayCount,
  bayMix,
  importedSlots,
  gpkgLayers,
  hiddenLayerNames = [],
  focusLayerRequest,
  slotDrawEnabled = false,
  onToggleSlotDraw,
  onDrawSlotClick,
  entityColorHex = '#0054A6',
  lang = 'en',
}: ZoneMapPickerProps) {
  const isAr = lang === 'ar';
  const [drawActive, setDrawActive] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(pickedCenter ? 16 : 12);
  const [mapMode, setMapMode] = useState<'map' | 'sat'>('map');

  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const labelsTileRef = useRef<L.TileLayer | null>(null);
  const existingLayerRef = useRef<L.LayerGroup | null>(null);
  const gpkgOverlayRef = useRef<L.LayerGroup | null>(null);
  const draftLayerRef = useRef<L.LayerGroup | null>(null);

  const drawActiveRef = useRef(drawActive);
  drawActiveRef.current = drawActive;
  const parcelAngleRef = useRef(parcelAngle);
  parcelAngleRef.current = parcelAngle;
  const pickedPolyRef = useRef(pickedPolygon);
  pickedPolyRef.current = pickedPolygon;
  const plannedBaysRef = useRef(plannedBayCount);
  plannedBaysRef.current = plannedBayCount;

  const onChangeCenterRef = useRef(onChangeCenter);
  onChangeCenterRef.current = onChangeCenter;
  const onChangePolygonRef = useRef(onChangePolygon);
  onChangePolygonRef.current = onChangePolygon;
  const slotDrawEnabledRef = useRef(slotDrawEnabled);
  slotDrawEnabledRef.current = slotDrawEnabled;
  const onDrawSlotClickRef = useRef(onDrawSlotClick);
  onDrawSlotClickRef.current = onDrawSlotClick;
  const onChangeParcelModeRef = useRef(onChangeParcelMode);
  onChangeParcelModeRef.current = onChangeParcelMode;

  const hiddenSet = useMemo(() => new Set(hiddenLayerNames), [hiddenLayerNames]);
  const boundaryLayerHidden = useMemo(() => {
    if (!gpkgLayers?.length) return false;
    const boundaryLayers = gpkgLayers.filter((l) => l.role === 'boundary');
    return boundaryLayers.length > 0 && boundaryLayers.every((l) => hiddenSet.has(l.tableName));
  }, [gpkgLayers, hiddenSet]);
  const slotsLayerHidden = useMemo(() => {
    if (!gpkgLayers?.length) return false;
    const slotLayers = gpkgLayers.filter((l) => l.role === 'slots');
    return slotLayers.length > 0 && slotLayers.every((l) => hiddenSet.has(l.tableName));
  }, [gpkgLayers, hiddenSet]);

  const interiorBays = useMemo(() => {
    if (importedSlots && importedSlots.length > 0) {
      if (slotsLayerHidden) return [];
      return importedSlots.map((slot) => {
        const mappedType: keyof BayMixCounts =
          slot.type === 'EV'
            ? 'ev'
            : slot.type === 'POD'
              ? 'pod'
              : slot.type === 'Premium'
                ? 'premium'
                : slot.type === 'Loading'
                  ? 'loading'
                  : 'standard';
        return {
          lat: slot.lat,
          lng: slot.lng,
          type: mappedType,
          code: slot.code,
          polygon: slot.polygon,
        };
      });
    }
    if (!pickedCenter && pickedPolygon.length < 3) return [];
    const fallbackCenter = pickedCenter || pickedPolygon[0];
    return distributeBaysInPolygon(pickedPolygon, fallbackCenter, plannedBayCount, bayMix).map(
      (b, idx) => ({ ...b, code: `B${idx + 1}`, polygon: b.polygon })
    );
  }, [importedSlots, slotsLayerHidden, pickedPolygon, pickedCenter, plannedBayCount, bayMix]);

  const polygonSqm = useMemo(() => computePolygonAreaSqm(pickedPolygon), [pickedPolygon]);
  const perimeterM = useMemo(() => computePolygonPerimeterMeters(pickedPolygon), [pickedPolygon]);

  // Initialize Leaflet Map with Google Maps Web Mercator CRS (Unlocked to Zoom 22 for Bay-Level CAD Inspection)
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const initialCenter: [number, number] = pickedCenter
      ? [pickedCenter.lat, pickedCenter.lng]
      : [24.47, 54.44];

    const map = L.map(mapElRef.current, {
      crs: L.CRS.EPSG3857,
      center: initialCenter,
      zoom: pickedCenter ? 16 : 12,
      minZoom: 3,
      maxZoom: 22,
      zoomSnap: 1,
      zoomDelta: 1,
      wheelPxPerZoomLevel: 60,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      touchZoom: true,
      boxZoom: true,
      zoomControl: false,
      attributionControl: false,
    });

    const tiles = L.tileLayer(buildGoogleTileUrl(isAr, 'map'), {
      subdomains: ['0', '1', '2', '3'],
      minZoom: 3,
      maxNativeZoom: 20,
      maxZoom: 22,
      tileSize: 256,
    }).addTo(map);

    // Custom high-priority panes so uploaded GeoPackage layers render above zone fills
    // and tooltips ALWAYS float cleanly above every layer, marker, and slot overlay
    const gpkgVectorPane = map.createPane('gpkgVectorPane');
    gpkgVectorPane.style.zIndex = '460';
    const gpkgMarkerPane = map.createPane('gpkgMarkerPane');
    gpkgMarkerPane.style.zIndex = '660';
    const defaultTooltipPane = map.getPane('tooltipPane');
    if (defaultTooltipPane) defaultTooltipPane.style.zIndex = '950';
    const slotTooltipPane = map.createPane('slotTooltipPane');
    slotTooltipPane.style.zIndex = '1050';
    slotTooltipPane.style.pointerEvents = 'none';

    const existingLayer = L.layerGroup().addTo(map);
    const gpkgOverlay = L.layerGroup().addTo(map);
    const draftLayer = L.layerGroup().addTo(map);

    map.on('zoomend', () => {
      setZoomLevel(Number(map.getZoom().toFixed(1)));
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const pt: LatLngPoint = {
        lat: +e.latlng.lat.toFixed(6),
        lng: +e.latlng.lng.toFixed(6),
      };
      if (slotDrawEnabledRef.current && onDrawSlotClickRef.current) {
        onDrawSlotClickRef.current(pt);
        return;
      }
      if (drawActiveRef.current) {
        const current = pickedPolyRef.current;
        // Close shape automatically if user clicks near Corner 1 when >= 3 vertices exist
        if (current.length >= 3 && haversineMeters(pt, current[0]) < 14) {
          setDrawActive(false);
          return;
        }
        const nextPoly = [...current, pt];
        onChangeParcelModeRef.current('custom');
        onChangePolygonRef.current(nextPoly);
        if (nextPoly.length >= 1) {
          const avgLat = nextPoly.reduce((acc, p) => acc + p.lat, 0) / nextPoly.length;
          const avgLng = nextPoly.reduce((acc, p) => acc + p.lng, 0) / nextPoly.length;
          onChangeCenterRef.current({ lat: +avgLat.toFixed(6), lng: +avgLng.toFixed(6) });
        }
      } else {
        onChangeParcelModeRef.current('auto');
        onChangeCenterRef.current(pt);
        onChangePolygonRef.current(
          buildAutoFootprint(pt, plannedBaysRef.current, parcelAngleRef.current)
        );
      }
    });

    mapRef.current = map;
    tileRef.current = tiles;
    existingLayerRef.current = existingLayer;
    gpkgOverlayRef.current = gpkgOverlay;
    draftLayerRef.current = draftLayer;

    setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      labelsTileRef.current = null;
      existingLayerRef.current = null;
      gpkgOverlayRef.current = null;
      draftLayerRef.current = null;
    };
  }, []);

  // Update tile URL language & Street/Satellite mode dynamically (avoid blank >z18 street tiles)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileRef.current) {
      map.removeLayer(tileRef.current);
      tileRef.current = null;
    }
    if (labelsTileRef.current) {
      map.removeLayer(labelsTileRef.current);
      labelsTileRef.current = null;
    }

    const baseTiles = L.tileLayer(buildGoogleTileUrl(isAr, mapMode), {
      subdomains: ['0', '1', '2', '3'],
      minZoom: 3,
      maxNativeZoom: 20,
      maxZoom: 22,
      tileSize: 256,
    }).addTo(map);
    baseTiles.bringToBack();
    tileRef.current = baseTiles;
  }, [isAr, mapMode]);

  // Smoothly pan & fit map when center jumps externally (e.g., GPKG upload or preset jump)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickedCenter) return;
    const current = map.getCenter();
    const dist = haversineMeters({ lat: current.lat, lng: current.lng }, pickedCenter);
    if (dist > 140) {
      if (pickedPolygon.length >= 3) {
        const bounds = L.latLngBounds(pickedPolygon.map((p) => [p.lat, p.lng] as [number, number]));
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 19, animate: true });
      } else {
        map.setView([pickedCenter.lat, pickedCenter.lng], 17, { animate: true });
      }
    }
  }, [pickedCenter?.lat, pickedCenter?.lng]);

  // Focus & zoom onto a specific GeoPackage layer when requested from the layer panel
  useEffect(() => {
    if (!focusLayerRequest || !mapRef.current || !gpkgLayers?.length) return;
    const target = gpkgLayers.find((l) => l.tableName === focusLayerRequest.tableName);
    if (!target || !target.features.length) return;
    const pts: Array<[number, number]> = [];
    for (const f of target.features) {
      for (const c of f.coords) pts.push([c.lat, c.lng]);
    }
    if (!pts.length) return;
    if (pts.length === 1) {
      mapRef.current.setView(pts[0], 20, { animate: true });
    } else {
      mapRef.current.fitBounds(L.latLngBounds(pts), { padding: [45, 45], maxZoom: 20, animate: true });
    }
  }, [focusLayerRequest, gpkgLayers]);

  // Render Existing Zones on the map for spacing context
  useEffect(() => {
    const layer = existingLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const z of zones) {
      const zLat = z.lat ?? 24.4945;
      const zLng = z.lng ?? 54.3695;
      const ent = entities.find((e) => e.id === z.entityId);
      const col = ent?.colorHex || '#0284C7';

      if (z.polygon && z.polygon.length >= 3) {
        L.polygon(
          z.polygon.map((p) => [p.lat, p.lng] as [number, number]),
          {
            color: col,
            weight: 1.8,
            opacity: 0.72,
            fillColor: col,
            fillOpacity: 0.14,
          }
        )
          .bindTooltip(`${escapeHtml(z.code)} · ${escapeHtml(z.name)}`, { direction: 'top' })
          .addTo(layer);
      }

      const badge = L.divIcon({
        className: '',
        iconSize: [74, 24],
        iconAnchor: [37, 12],
        html: `<div style="display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:8px;background:rgba(15,23,42,0.86);border:1.5px solid ${col};color:#fff;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 4px 10px rgba(15,23,42,0.24)"><span style="width:6px;height:6px;border-radius:99px;background:${col};display:inline-block"></span>${escapeHtml(z.code)}</div>`,
      });
      L.marker([zLat, zLng], { icon: badge, interactive: false }).addTo(layer);
    }
  }, [zones, entities]);

  // Render Imported GeoPackage Multi-Layer Vectors (Aisles, Sensor Poles, Extra Polygons, Points, Attributes)
  useEffect(() => {
    const layerGroup = gpkgOverlayRef.current;
    if (!layerGroup) return;
    layerGroup.clearLayers();
    if (!gpkgLayers?.length) return;

    const primarySlotsTable = gpkgLayers.find((l) => l.role === 'slots')?.tableName;

    for (const layer of gpkgLayers) {
      if (hiddenSet.has(layer.tableName)) continue;

      for (const feat of layer.features) {
        const attrText = feat.props
          ? Object.entries(feat.props)
              .slice(0, 3)
              .map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(String(v))}`)
              .join(' · ')
          : '';
        const tip = `<strong>${escapeHtml(layer.tableName)}</strong>${
          feat.label ? ` · ${escapeHtml(feat.label)}` : ''
        }${attrText ? `<br/><span style="opacity:.85">${attrText}</span>` : ''}`;

        if (feat.kind === 'polygon' && feat.coords.length >= 3) {
          const isBoundary = layer.role === 'boundary';
          L.polygon(
            feat.coords.map((p) => [p.lat, p.lng] as [number, number]),
            {
              pane: 'gpkgVectorPane',
              color: layer.colorHex,
              weight: isBoundary ? 2.6 : 2.2,
              dashArray: isBoundary || layer.role === 'slots' ? undefined : '5 3',
              fillColor: layer.colorHex,
              fillOpacity: isBoundary ? (layer.features.length > 1 ? 0.14 : 0.04) : 0.24,
            }
          )
            .bindTooltip(tip, { direction: 'top' })
            .addTo(layerGroup);
        } else if (feat.kind === 'polyline' && feat.coords.length >= 2) {
          const latlngs = feat.coords.map((p) => [p.lat, p.lng] as [number, number]);
          L.polyline(latlngs, {
            pane: 'gpkgVectorPane',
            color: '#FFFFFF',
            weight: layer.role === 'aisles' ? 5.6 : 4.6,
            opacity: 0.65,
            interactive: false,
          }).addTo(layerGroup);
          L.polyline(latlngs, {
            pane: 'gpkgVectorPane',
            color: layer.colorHex,
            weight: layer.role === 'aisles' ? 3.4 : 2.6,
            opacity: 0.96,
            dashArray: layer.role === 'aisles' ? '9 5' : undefined,
          })
            .bindTooltip(tip, { sticky: true })
            .addTo(layerGroup);
        } else if (feat.kind === 'point' && feat.coords[0]) {
          // Primary slots layer points already render via BAY_DOT_COLORS when importedSlots is populated;
          // secondary slot layers & all non-slot point layers ALWAYS render distinctly on gpkgMarkerPane
          if (
            layer.role === 'slots' &&
            layer.tableName === primarySlotsTable &&
            importedSlots &&
            importedSlots.length > 0
          ) {
            continue;
          }
          const pt = feat.coords[0];
          if (layer.role === 'cameras') {
            const camIcon = L.divIcon({
              className: '',
              iconSize: [24, 24],
              iconAnchor: [12, 12],
              html: `<div style="width:24px;height:24px;border-radius:8px;background:#0891B2;border:2px solid #FFFFFF;box-shadow:0 4px 12px rgba(8,145,178,0.45);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:900;">CAM</div>`,
            });
            L.marker([pt.lat, pt.lng], { icon: camIcon, pane: 'gpkgMarkerPane' })
              .bindTooltip(tip, { direction: 'top' })
              .addTo(layerGroup);
          } else {
            L.circleMarker([pt.lat, pt.lng], {
              pane: 'gpkgMarkerPane',
              radius: 6,
              color: '#FFFFFF',
              weight: 2,
              fillColor: layer.colorHex,
              fillOpacity: 0.96,
            })
              .bindTooltip(tip, { direction: 'top' })
              .addTo(layerGroup);
          }
        }
      }
    }
  }, [gpkgLayers, hiddenSet, importedSlots]);

  // Render Draft Parcel Polygon, Draggable Corner Handles, Interior Bay Dots & Draggable Center Pin
  useEffect(() => {
    const layer = draftLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!boundaryLayerHidden) {
      if (pickedPolygon.length >= 3) {
        L.polygon(
          pickedPolygon.map((p) => [p.lat, p.lng] as [number, number]),
          {
            color: drawActive ? '#059669' : entityColorHex,
            weight: 2.5,
            dashArray: drawActive ? '6 4' : undefined,
            fillColor: drawActive ? '#10B981' : entityColorHex,
            fillOpacity: 0.2,
          }
        ).addTo(layer);
      } else if (pickedPolygon.length === 2) {
        L.polyline(
          pickedPolygon.map((p) => [p.lat, p.lng] as [number, number]),
          { color: '#059669', weight: 2.5, dashArray: '5 4' }
        ).addTo(layer);
      }
    }

    // Color-coded parking bay dots laid inside the actual polygon (with hover bay code tooltip)
    for (const bay of interiorBays) {
      if (bay.polygon && bay.polygon.length >= 3) {
        L.polygon(
          bay.polygon.map((p) => [p.lat, p.lng] as [number, number]),
          {
            color: BAY_DOT_COLORS[bay.type],
            weight: 2,
            fillColor: BAY_DOT_COLORS[bay.type],
            fillOpacity: 0.45,
          }
        )
          .bindTooltip(`${escapeHtml(bay.code)} · ${bay.type.toUpperCase()}`, { direction: 'top' })
          .addTo(layer);
      } else {
        L.circleMarker([bay.lat, bay.lng], {
          radius: zoomLevel >= 19 ? 5.2 : 3.8,
          color: '#FFFFFF',
          weight: 1.3,
          fillColor: BAY_DOT_COLORS[bay.type],
          fillOpacity: 0.96,
        })
          .bindTooltip(`${escapeHtml(bay.code)} · ${bay.type.toUpperCase()}`, { direction: 'top' })
          .addTo(layer);
      }
    }

    // Draggable Corner Vertex Handles (hidden cleanly if user toggled off boundary layer)
    if (!boundaryLayerHidden) {
      pickedPolygon.forEach((pt, idx) => {
        const isCloseTarget = drawActive && idx === 0 && pickedPolygon.length >= 3;
        const handleIcon = L.divIcon({
          className: '',
          iconSize: [20, 20],
          iconAnchor: [10, 10],
          html: `<div style="width:20px;height:20px;border-radius:999px;background:${
            isCloseTarget ? '#059669' : '#FFFFFF'
          };border:2.5px solid ${
            drawActive ? '#059669' : entityColorHex
          };color:${isCloseTarget ? '#FFFFFF' : '#0F172A'};display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:900;box-shadow:0 3px 8px rgba(15,23,42,0.28);cursor:grab;">${
            idx + 1
          }</div>`,
        });

        const handleMarker = L.marker([pt.lat, pt.lng], {
          icon: handleIcon,
          draggable: true,
        }).addTo(layer);

        handleMarker.bindTooltip(
          isCloseTarget
            ? isAr
              ? 'انقر للإغلاق أو اسحب للتعديل'
              : 'Click to close shape or drag corner'
            : isAr
              ? `اسحب الزاوية ${idx + 1}`
              : `Drag corner ${idx + 1}`,
          { direction: 'top' }
        );

        handleMarker.on('dragend', () => {
          const ll = handleMarker.getLatLng();
          const updated = pickedPolyRef.current.map((item, i) =>
            i === idx ? { lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) } : item
          );
          onChangeParcelModeRef.current('custom');
          onChangePolygonRef.current(updated);
          if (updated.length >= 3) {
            const avgLat = updated.reduce((acc, p) => acc + p.lat, 0) / updated.length;
            const avgLng = updated.reduce((acc, p) => acc + p.lng, 0) / updated.length;
            onChangeCenterRef.current({ lat: +avgLat.toFixed(6), lng: +avgLng.toFixed(6) });
          }
        });

        if (isCloseTarget) {
          handleMarker.on('click', () => setDrawActive(false));
        }
      });
    }

    // Draggable Center Pin Marker ("P") — rendered only when a parking location has been placed
    if (pickedCenter) {
      const pinIcon = L.divIcon({
        className: '',
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        html: `<div style="width:34px;height:34px;border-radius:11px;background:${entityColorHex};border:2.5px solid #ffffff;box-shadow:0 8px 20px rgba(15,23,42,0.34);display:flex;align-items:center;justify-content:center;color:#ffffff;font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:900;cursor:grab;">P</div>`,
      });
      const centerMarker = L.marker([pickedCenter.lat, pickedCenter.lng], {
        icon: pinIcon,
        draggable: true,
      }).addTo(layer);
      centerMarker.bindTooltip(
        isAr ? 'اسحب لتغيير مركز الموقع' : 'Drag pin to relocate zone',
        { direction: 'top' }
      );
      centerMarker.on('dragend', () => {
        const ll = centerMarker.getLatLng();
        const nextCenter = { lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) };
        const dLat = nextCenter.lat - pickedCenter.lat;
        const dLng = nextCenter.lng - pickedCenter.lng;
        onChangeCenterRef.current(nextCenter);
        if (pickedPolyRef.current.length >= 3) {
          onChangePolygonRef.current(
            pickedPolyRef.current.map((p) => ({
              lat: +(p.lat + dLat).toFixed(6),
              lng: +(p.lng + dLng).toFixed(6),
            }))
          );
        }
      });
    }
  }, [pickedCenter, pickedPolygon, interiorBays, drawActive, entityColorHex, isAr, boundaryLayerHidden, zoomLevel]);

  const flyToPreset = (preset: AbuDhabiSectorPreset) => {
    const pt = { lat: preset.lat, lng: preset.lng };
    setDrawActive(false);
    onChangeParcelMode('auto');
    onChangeCenter(pt, preset);
    onChangePolygon(buildAutoFootprint(pt, plannedBayCount, parcelAngle));
    mapRef.current?.setView([preset.lat, preset.lng], 16, { animate: true });
  };

  const handleEnterDrawMode = () => {
    onChangeParcelMode('custom');
    setDrawActive(true);
    // Start a fresh canvas if user already has an auto-generated rectangle so clicking feels crisp
    if (parcelMode === 'auto') {
      onChangePolygon([]);
    }
  };

  const handleSelectAutoParcel = () => {
    setDrawActive(false);
    onChangeParcelMode('auto');
    if (pickedCenter) {
      onChangePolygon(buildAutoFootprint(pickedCenter, plannedBayCount, parcelAngle));
    }
  };

  const handleUndoVertex = () => {
    if (pickedPolygon.length === 0) return;
    onChangePolygon(pickedPolygon.slice(0, -1));
  };

  const nearestInfo = useMemo(() => {
    if (!zones.length || !pickedCenter) return null;
    let bestZone = zones[0];
    let bestDist = Infinity;
    for (const z of zones) {
      const dist = haversineMeters(pickedCenter, {
        lat: z.lat ?? 24.4945,
        lng: z.lng ?? 54.3695,
      });
      if (dist < bestDist) {
        bestDist = dist;
        bestZone = z;
      }
    }
    return { zone: bestZone, meters: Math.round(bestDist) };
  }, [zones, pickedCenter]);

  return (
    <div className="space-y-2.5">
      {/* Sector Preset Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 me-0.5">
          <Compass className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
          {pickLang(lang, {
            en: 'Sector:',
            ar: 'القطاع:',
            ur: 'سیکٹر:',
            ru: 'Сектор:',
          })}
        </span>
        {ABU_DHABI_PRESETS.map((preset) => {
          const isNear = pickedCenter
            ? haversineMeters(pickedCenter, { lat: preset.lat, lng: preset.lng }) < 280
            : false;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => flyToPreset(preset)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${
                isNear
                  ? 'bg-[#0054A6] text-white border-[#0054A6] shadow-2xs'
                  : 'bg-slate-100/90 hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700'
              }`}
            >
              {isAr ? preset.labelAr : preset.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Yandex Map Stage */}
      <div className="relative h-[330px] sm:h-[365px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
        <div className="isolate z-0 w-full h-full">
          <div key="gmaps-epsg3857-picker" ref={mapElRef} className="w-full h-full cursor-crosshair" />
        </div>

        {/* Top-Left Spatial Mode & Boundary Controls */}
        <div className="absolute top-2.5 start-2.5 end-12 z-10 flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-sm backdrop-blur-md">
            <button
              type="button"
              onClick={handleSelectAutoParcel}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                !drawActive && parcelMode === 'auto'
                  ? 'bg-[#0054A6] text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  en: 'Auto Parcel',
                  ar: 'قطعة تلقائية',
                  ur: 'آٹو پارسل',
                  ru: 'Авто-контур',
                })}
              </span>
            </button>

            <button
              type="button"
              onClick={handleEnterDrawMode}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                drawActive || parcelMode === 'custom'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Pentagon className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  en: 'Draw Boundary',
                  ar: 'رسم الحدود',
                  ur: 'حدود کھینچیں',
                  ru: 'Рисовать',
                })}
              </span>
            </button>

            {onToggleSlotDraw && (
              <button
                type="button"
                onClick={onToggleSlotDraw}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  slotDrawEnabled
                    ? 'bg-[#0054A6] text-white shadow-xs ring-2 ring-[#0054A6]/25'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Pentagon className="w-3.5 h-3.5" />
                <span>
                  {pickLang(lang, {
                    en: slotDrawEnabled ? 'Drawing Slots' : 'Draw Slots',
                    ar: slotDrawEnabled ? 'جارٍ رسم المواقف' : 'رسم المواقف',
                    ur: 'سلاٹس بنائیں',
                    ru: 'Слоты',
                  })}
                </span>
              </button>
            )}
          </div>

          {!drawActive && parcelMode === 'auto' && (
            <button
              type="button"
              onClick={onRotateParcel}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white shadow-sm cursor-pointer"
              title="Rotate parcel 15° to match street alignment"
            >
              <RotateCw className="w-3.5 h-3.5 text-[#0054A6]" />
              <span>{parcelAngle}°</span>
            </button>
          )}

          {drawActive && (
            <>
              {pickedPolygon.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndoVertex}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white shadow-sm cursor-pointer"
                  title="Undo last corner"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تراجع' : 'Undo'}</span>
                </button>
              )}

              {pickedPolygon.length >= 3 && (
                <button
                  type="button"
                  onClick={() => setDrawActive(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-sm cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تثبيت الشكل' : 'Close Shape'}</span>
                </button>
              )}

              {pickedPolygon.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangePolygon([])}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 shadow-sm cursor-pointer"
                  title="Clear vertices and redraw"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Top-Right Zoom (up to Max 22x), Satellite Switch & Recenter */}
        <div className="absolute top-2.5 end-2.5 z-10 flex flex-col gap-1">
          <div className="w-8 py-0.5 rounded-lg bg-slate-900/88 text-white font-mono text-[9.5px] font-bold text-center tabular-nums shadow-sm">
            Z{zoomLevel}
          </div>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            className="w-8 h-8 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white font-bold text-sm shadow-sm cursor-pointer hover:bg-white"
            title="Zoom in (up to level 22)"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            className="w-8 h-8 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white font-bold text-sm shadow-sm cursor-pointer hover:bg-white"
            title="Zoom out"
          >
            -
          </button>
          <button
            type="button"
            onClick={() =>
              pickedCenter
                ? mapRef.current?.setView([pickedCenter.lat, pickedCenter.lng], 21, { animate: true })
                : mapRef.current?.setView([24.47, 54.44], 15, { animate: true })
            }
            className="w-8 h-8 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-sm cursor-pointer hover:bg-white"
            title={isAr ? 'أقصى تقريب للمواقف (22x)' : 'Max bay zoom (21x–22x)'}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMapMode((m) => (m === 'map' ? 'sat' : 'map'))}
            className={`w-8 h-8 rounded-xl border flex items-center justify-center shadow-sm cursor-pointer transition-colors ${
              mapMode === 'sat'
                ? 'bg-[#0054A6] border-[#0054A6] text-white'
                : 'bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white'
            }`}
            title={mapMode === 'sat' ? 'Switch to Google Streets' : 'Switch to Google Satellite'}
          >
            <Satellite className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              pickedCenter
                ? mapRef.current?.setView([pickedCenter.lat, pickedCenter.lng], 17, { animate: true })
                : mapRef.current?.setView([24.47, 54.44], 12, { animate: true })
            }
            className="w-8 h-8 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[#0054A6] dark:text-sky-400 flex items-center justify-center shadow-sm cursor-pointer hover:bg-white"
            title={pickedCenter ? 'Center on parcel' : 'Reset map overview'}
          >
            <Crosshair className="w-4 h-4" />
          </button>
        </div>

        {/* Clean Guidance & Live Geometry Status Bar */}
        <div className="absolute bottom-2.5 inset-x-2.5 z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-900/88 text-white text-[11px] backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            {drawActive ? (
              <span className="text-emerald-300 font-semibold truncate">
                {pickedPolygon.length < 3
                  ? isAr
                    ? `انقر على الخريطة لإضافة الزاوية ${pickedPolygon.length + 1} (3 نقاط على الأقل)`
                    : `Click map to place corner ${pickedPolygon.length + 1} (${Math.max(0, 3 - pickedPolygon.length)} more to close)`
                  : isAr
                    ? `${pickedPolygon.length} زوايا · اسحب أي زاوية أو انقر 1 للإغلاق`
                    : `${pickedPolygon.length} corners · Drag handles or click Corner 1 to lock`}
              </span>
            ) : !pickedCenter && pickedPolygon.length === 0 ? (
              <span className="text-sky-200 font-semibold truncate">
                {isAr
                  ? 'انقر في أي مكان على الخريطة أو اختر قطاعاً أعلاه لتحديد الموقع'
                  : 'Click anywhere on the map or pick a sector above to place location'}
              </span>
            ) : (
              <span className="text-slate-200 truncate">
                {parcelMode === 'auto'
                  ? isAr
                    ? 'انقر أو اسحب الدبوس P — المساحة تتكيف مع عدد المواقف'
                    : 'Click map or drag pin P — auto-sized to bays'
                  : isAr
                    ? 'حدود مخصصة — اسحب أي زاوية 1..4 لتعديل المساحة'
                    : 'Custom boundary — drag corner handles anytime'}
              </span>
            )}
          </div>

          <div className="font-mono tabular-nums text-[10.5px] text-slate-200 flex items-center gap-2 shrink-0">
            {polygonSqm > 0 && (
              <span className="text-sky-300 font-bold">
                {polygonSqm.toLocaleString()} m² · {perimeterM}m
              </span>
            )}
            {nearestInfo && (
              <span className="hidden sm:inline text-slate-400">
                | {nearestInfo.zone.code}{' '}
                {nearestInfo.meters < 1000
                  ? `${nearestInfo.meters}m`
                  : `${(nearestInfo.meters / 1000).toFixed(1)}km`}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   YandexGeoNetworkMap — Reused in DigitalTwinView for Live Geo Mode & Custom Zones
   ========================================================================= */

export function YandexGeoNetworkMap({
  zones,
  spaces,
  entities,
  focusedZoneId,
  highlightedSpaceId = null,
  mapAssets = [],
  layersTopOffsetPx = 64,
  onSelectZone,
  onSelectSpace,
  onSelectAsset,
  lang = 'en',
  className = 'w-full h-full',
}: {
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  entities: ParkingEntity[];
  focusedZoneId: string;
  highlightedSpaceId?: string | null;
  mapAssets?: Array<{
    kind: 'robot' | 'inspector' | 'patrol';
    id: string;
    name: string;
    status: string;
    lat: number;
    lng: number;
    zoneId?: string;
    batteryPct?: number;
  }>;
  layersTopOffsetPx?: number;
  onSelectZone: (zoneId: string) => void;
  onSelectSpace: (spaceId: string) => void;
  onSelectAsset?: (asset: {
    kind: 'robot' | 'inspector' | 'patrol';
    id: string;
    name: string;
    zoneId?: string;
  }) => void;
  lang?: Language;
  className?: string;
}) {
  const isAr = lang === 'ar';
  const [zoomLevel, setZoomLevel] = useState(focusedZoneId !== 'ALL' || zones.length === 1 ? 19 : 16);
  const [mapMode, setMapMode] = useState<'map' | 'sat'>('map');
  const [layersOpen, setLayersOpen] = useState(false);
  const [hiddenLayers, setHiddenLayers] = useState<string[]>([]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const labelsTileRef = useRef<L.TileLayer | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);
  const gpkgOverlayRef = useRef<L.LayerGroup | null>(null);
  const focusMaskRef = useRef<L.LayerGroup | null>(null);
  const lastAutoFitKeyRef = useRef<string>('');

  const onSelectZoneRef = useRef(onSelectZone);
  onSelectZoneRef.current = onSelectZone;
  const onSelectSpaceRef = useRef(onSelectSpace);
  onSelectSpaceRef.current = onSelectSpace;
  const onSelectAssetRef = useRef(onSelectAsset);
  onSelectAssetRef.current = onSelectAsset;

  const activeGpkgLayers = useMemo(() => {
    const out: Array<{ key: string; zoneCode: string; layer: ZoneGpkgLayer }> = [];
    const relevantZones =
      focusedZoneId !== 'ALL' ? zones.filter((z) => z.id === focusedZoneId) : zones;
    for (const z of relevantZones) {
      if (!z.gpkgLayers?.length) continue;
      for (const layer of z.gpkgLayers) {
        out.push({ key: `${z.id}:${layer.tableName}`, zoneCode: z.code, layer });
      }
    }
    return out;
  }, [zones, focusedZoneId]);

  const hiddenSet = useMemo(() => new Set(hiddenLayers), [hiddenLayers]);
  const zonesIdKey = useMemo(() => zones.map((z) => z.id).sort().join(','), [zones]);

  const computeFocusBounds = useCallback((): {
    bounds: L.LatLngBounds | null;
    center: [number, number];
    fallbackZoom: number;
    maxZoom: number;
  } => {
    const targetZones =
      focusedZoneId !== 'ALL'
        ? zones.filter((z) => z.id === focusedZoneId)
        : zones.length <= 1
          ? zones
          : (() => {
              const anchor = zones[0];
              const anchorLat = anchor?.lat ?? 24.4945;
              const anchorLng = anchor?.lng ?? 54.3695;
              const localCluster = zones.filter(
                (z) =>
                  haversineMeters(
                    { lat: anchorLat, lng: anchorLng },
                    { lat: z.lat ?? anchorLat, lng: z.lng ?? anchorLng }
                  ) < 350_000
              );
              return localCluster.length > 0 ? localCluster : zones;
            })();

    const anchor = targetZones[0] || zones[0];
    const center: [number, number] = [anchor?.lat ?? 24.4945, anchor?.lng ?? 54.3695];
    const isSingleParkingFocus = focusedZoneId !== 'ALL' || targetZones.length === 1;
    const pts: Array<[number, number]> = [];
    const targetZoneIds = new Set(targetZones.map((z) => z.id));

    for (const z of targetZones) {
      if (z.polygon && z.polygon.length >= 3) {
        for (const p of z.polygon) pts.push([p.lat, p.lng]);
      }
      if (isSingleParkingFocus && z.gpkgLayers?.length) {
        for (const layer of z.gpkgLayers) {
          if (layer.role === 'slots' || layer.role === 'boundary' || layer.role === 'aisles') {
            for (const f of layer.features) {
              for (const c of f.coords) pts.push([c.lat, c.lng]);
            }
          }
        }
      }
    }

    if (isSingleParkingFocus) {
      for (const sp of spaces) {
        if (targetZoneIds.has(sp.zoneId) && typeof sp.lat === 'number' && typeof sp.lng === 'number') {
          pts.push([sp.lat, sp.lng]);
        }
      }
    }

    if (pts.length === 0) {
      for (const z of targetZones) {
        if (typeof z.lat === 'number' && typeof z.lng === 'number') {
          pts.push([z.lat, z.lng]);
        }
      }
    }

    if (pts.length >= 2) {
      return {
        bounds: L.latLngBounds(pts),
        center,
        fallbackZoom: isSingleParkingFocus ? 19 : 16,
        maxZoom: isSingleParkingFocus ? 19 : 17,
      };
    }
    return {
      bounds: null,
      center: pts[0] || center,
      fallbackZoom: isSingleParkingFocus ? 19 : 16,
      maxZoom: isSingleParkingFocus ? 19 : 17,
    };
  }, [zones, spaces, focusedZoneId]);

  const computeFocusBoundsRef = useRef(computeFocusBounds);
  computeFocusBoundsRef.current = computeFocusBounds;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const initial = computeFocusBoundsRef.current();

    const map = L.map(containerRef.current, {
      crs: L.CRS.EPSG3857,
      center: initial.center,
      zoom: initial.fallbackZoom,
      minZoom: 3,
      maxZoom: 22,
      zoomSnap: 1,
      zoomDelta: 1,
      wheelPxPerZoomLevel: 60,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      touchZoom: true,
      boxZoom: true,
      zoomControl: false,
      attributionControl: false,
    });

    const tiles = L.tileLayer(buildGoogleTileUrl(isAr, 'map'), {
      subdomains: ['0', '1', '2', '3'],
      minZoom: 3,
      maxNativeZoom: 20,
      maxZoom: 22,
      tileSize: 256,
    }).addTo(map);

    map.on('zoomend', () => {
      setZoomLevel(Number(map.getZoom().toFixed(1)));
    });

    // Dedicated pane hierarchy:
    // 390: grey surroundings focus mask | 400: zone fills | 460: GPKG context | 540: clickable slot rects
    // 660: GPKG markers | 680: clickable bay hits | 950: map tooltips | 1050: elevated slot hover tooltips
    const focusMaskPane = map.createPane('focusMaskPane');
    focusMaskPane.style.zIndex = '390';
    focusMaskPane.style.pointerEvents = 'none';
    const gpkgVectorPane = map.createPane('gpkgVectorPane');
    gpkgVectorPane.style.zIndex = '460';
    const baySlotsPane = map.createPane('baySlotsPane');
    baySlotsPane.style.zIndex = '540';
    const gpkgMarkerPane = map.createPane('gpkgMarkerPane');
    gpkgMarkerPane.style.zIndex = '660';
    const bayHitPane = map.createPane('bayHitPane');
    bayHitPane.style.zIndex = '680';
    const defaultTooltipPane = map.getPane('tooltipPane');
    if (defaultTooltipPane) defaultTooltipPane.style.zIndex = '950';
    const slotTooltipPane = map.createPane('slotTooltipPane');
    slotTooltipPane.style.zIndex = '1050';
    slotTooltipPane.style.pointerEvents = 'none';

    const focusMask = L.layerGroup().addTo(map);
    const overlay = L.layerGroup().addTo(map);
    const gpkgOverlay = L.layerGroup().addTo(map);
    mapRef.current = map;
    tileRef.current = tiles;
    focusMaskRef.current = focusMask;
    overlayRef.current = overlay;
    gpkgOverlayRef.current = gpkgOverlay;

    const applyInitialFocus = () => {
      map.invalidateSize(false);
      const target = computeFocusBoundsRef.current();
      if (target.bounds && target.bounds.isValid()) {
        map.fitBounds(target.bounds, {
          padding: [36, 36],
          maxZoom: target.maxZoom,
          animate: false,
        });
      } else {
        map.setView(target.center, target.fallbackZoom, { animate: false });
      }
      setZoomLevel(Number(map.getZoom().toFixed(1)));
    };

    applyInitialFocus();
    const t1 = window.setTimeout(applyInitialFocus, 140);
    const t2 = window.setTimeout(applyInitialFocus, 360);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      labelsTileRef.current = null;
      focusMaskRef.current = null;
      overlayRef.current = null;
      gpkgOverlayRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileRef.current) {
      map.removeLayer(tileRef.current);
      tileRef.current = null;
    }
    if (labelsTileRef.current) {
      map.removeLayer(labelsTileRef.current);
      labelsTileRef.current = null;
    }

    const baseTiles = L.tileLayer(buildGoogleTileUrl(isAr, mapMode), {
      subdomains: ['0', '1', '2', '3'],
      minZoom: 3,
      maxNativeZoom: 20,
      maxZoom: 22,
      tileSize: 256,
    }).addTo(map);
    baseTiles.bringToBack();
    tileRef.current = baseTiles;
  }, [isAr, mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = overlayRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    for (const z of zones) {
      const zLat = z.lat ?? 24.4945;
      const zLng = z.lng ?? 54.3695;
      const ent = entities.find((e) => e.id === z.entityId);
      const col = ent?.colorHex || '#0054A6';
      const isFocused = focusedZoneId === z.id;
      const zSpaces = spaces.filter((s) => s.zoneId === z.id && s.type !== 'Restricted');
      const freeCount = zSpaces.filter((s) => s.status === 'free').length;

      const boundaryLayers = z.gpkgLayers?.filter((l) => l.role === 'boundary') ?? [];
      const hideZoneBoundary =
        boundaryLayers.length > 0 &&
        boundaryLayers.every((l) => hiddenSet.has(`${z.id}:${l.tableName}`));

      if (z.polygon && z.polygon.length >= 3 && !hideZoneBoundary) {
        const poly = L.polygon(
          z.polygon.map((p) => [p.lat, p.lng] as [number, number]),
          {
            color: isFocused ? '#FFFFFF' : col,
            weight: isFocused ? 3 : 2,
            fillColor: col,
            fillOpacity: isFocused ? 0.16 : 0.12,
          }
        ).addTo(layer);
        poly.on('click', () => onSelectZoneRef.current(z.id));
      }
      void zLat;
      void zLng;
      void freeCount;
    }

    // Show individual bay pins for focused zone OR whenever the active area has a single zone (e.g. Parking Pilot PZ_K11)
    const effectiveBayZoneId =
      focusedZoneId !== 'ALL' ? focusedZoneId : zones.length === 1 ? zones[0].id : null;
    const focusedZoneObj = effectiveBayZoneId
      ? zones.find((z) => z.id === effectiveBayZoneId)
      : undefined;
    const focusedSlotLayers = focusedZoneObj?.gpkgLayers?.filter((l) => l.role === 'slots') ?? [];
    const hideZoneSlots =
      focusedZoneObj &&
      focusedSlotLayers.length > 0 &&
      focusedSlotLayers.every((l) => hiddenSet.has(`${focusedZoneObj.id}:${l.tableName}`));

    const visibleBays =
      effectiveBayZoneId && !hideZoneSlots
        ? spaces.filter((s) => s.zoneId === effectiveBayZoneId)
        : [];

    const buildSlotTooltipHtml = (sp: ParkingSpace) => {
      const statusCfg =
        sp.status === 'free'
          ? { dot: '#10B981', text: '#6EE7B7', label: isAr ? 'شاغر' : 'Free' }
          : sp.status === 'violation'
            ? {
                dot: '#F43F5E',
                text: '#FDA4AF',
                label:
                  sp.paymentStatus === 'expired'
                    ? isAr
                      ? 'تذكرة منتهية · مخالفة'
                      : 'Expired · Violation'
                    : isAr
                      ? 'مخالفة'
                      : 'Violation',
              }
            : sp.paymentStatus === 'expired'
              ? { dot: '#EA580C', text: '#FDBA74', label: isAr ? 'تذكرة منتهية' : 'Expired Ticket' }
              : sp.status === 'awaiting_review'
                ? { dot: '#F59E0B', text: '#FCD34D', label: isAr ? 'قيد المراجعة' : 'Awaiting Review' }
                : { dot: '#38BDF8', text: '#7DD3FC', label: isAr ? 'مشغول' : 'Occupied' };
      const rmsTag =
        sp.rmsSlotId && sp.rmsSlotId !== sp.code
          ? `<span style="font-family:'JetBrains Mono',monospace;font-size:9.5px;color:#94A3B8">· ${escapeHtml(sp.rmsSlotId)}</span>`
          : '';
      const secondRow =
        sp.status !== 'free' && sp.plate
          ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:5px;padding-top:5px;border-top:1px solid rgba(148,163,184,0.2)">
               <span style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:800;letter-spacing:0.03em;color:#FFFFFF;background:rgba(255,255,255,0.1);padding:2px 6px;border-radius:6px">${escapeHtml(sp.plate)}</span>
               <span style="font-size:10px;color:#CBD5E1;font-weight:600">${escapeHtml(sp.type)}</span>
             </div>`
          : `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:4px;font-size:10px;color:#94A3B8;font-weight:600">
               <span>${escapeHtml(sp.type)}</span>
               <span style="color:#CBD5E1">${isAr ? 'اضغط للتفاصيل' : 'Click to inspect'}</span>
             </div>`;
      return `<div dir="${isAr ? 'rtl' : 'ltr'}" style="padding:7px 11px;min-width:148px;font-family:'Plus Jakarta Sans','Cairo',sans-serif">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div style="display:inline-flex;align-items:center;gap:6px">
            <span style="width:8px;height:8px;border-radius:9999px;background:${statusCfg.dot};box-shadow:0 0 0 2px rgba(255,255,255,0.22);display:inline-block;flex-shrink:0"></span>
            <span style="font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:800;color:#FFFFFF">${escapeHtml(sp.code)}</span>
            ${rmsTag}
          </div>
          <span style="font-size:10px;font-weight:800;color:${statusCfg.text};letter-spacing:0.02em">${statusCfg.label}</span>
        </div>
        ${secondRow}
      </div>`;
    };

    const slotTooltipOpts: L.TooltipOptions = {
      pane: 'slotTooltipPane',
      direction: 'top',
      offset: [0, -10],
      opacity: 1,
      className: 'saaed-slot-tooltip',
    };

    const zonesWithGpkgSlots = new Set(
      zones
        .filter((z) => z.gpkgLayers?.some((l) => l.role === 'slots' && l.features.length > 0))
        .map((z) => z.id)
    );
    const zoneAngleMap = new Map<string, number>();
    for (const z of zones) {
      zoneAngleMap.set(z.id, deriveZoneEdgeAngleDeg(z.polygon));
    }

    for (const sp of visibleBays) {
      if (typeof sp.lat !== 'number' || typeof sp.lng !== 'number') continue;
      // Draw custom Restricted zone/area polygon in dashed rose-red (no status dot)
      if ((sp.type as string) === 'Restricted') {
        if (sp.vehicleBbox && sp.vehicleBbox.length >= 3) {
          const rPoly = L.polygon(
            sp.vehicleBbox.map((c) => [c.lat, c.lng] as [number, number]),
            {
              pane: 'bayHitPane',
              color: '#E11D48',
              weight: 2.6,
              dashArray: '5, 4',
              fillColor: '#E11D48',
              fillOpacity: 0.34,
            }
          )
            .bindTooltip(`<b>${escapeHtml(sp.code)}</b> · RESTRICTED AREA`, {
              direction: 'top',
              sticky: true,
            })
            .addTo(layer);
          rPoly.on('mouseover', () => {
            rPoly.setStyle({ weight: 3.4, fillOpacity: 0.48 });
            rPoly.bringToFront();
          });
          rPoly.on('mouseout', () => {
            rPoly.setStyle({ weight: 2.6, fillOpacity: 0.34 });
          });
          rPoly.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectSpaceRef.current(sp.id);
          });
        }
        continue;
      }
      const dotColor =
        sp.status === 'free'
          ? '#10B981'
          : sp.status === 'violation'
            ? '#E11D48'
            : sp.paymentStatus === 'expired'
              ? '#EA580C'
              : sp.status === 'awaiting_review' || sp.paymentStatus === 'grace_period'
                ? '#F59E0B'
                : '#0284C7';
      const slotTipHtml = buildSlotTooltipHtml(sp);
      // Draw crisp oriented 2.6m x 5.2m bay rectangle for zones without GeoPackage slot polygons
      if (!zonesWithGpkgSlots.has(sp.zoneId)) {
        const bayAngle =
          typeof sp.angle === 'number' && sp.angle !== 0
            ? sp.angle
            : zoneAngleMap.get(sp.zoneId) || 0;
        const rectCoords = buildParkingSlotRect(sp.lat, sp.lng, bayAngle, 2.6, 5.2);
        const bayRect = L.polygon(rectCoords, {
          pane: 'baySlotsPane',
          color: dotColor,
          weight: 2.2,
          fillColor: dotColor,
          fillOpacity: 0.24,
          interactive: true,
        })
          .bindTooltip(slotTipHtml, slotTooltipOpts)
          .addTo(layer);
        bayRect.on('mouseover', () => {
          bayRect.setStyle({ weight: 3.2, fillOpacity: 0.44 });
          bayRect.bringToFront();
        });
        bayRect.on('mouseout', () => {
          bayRect.setStyle({ weight: 2.2, fillOpacity: 0.24 });
        });
        bayRect.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectSpaceRef.current(sp.id);
        });
      }
      if (sp.vehicleBbox && sp.vehicleBbox.length >= 3) {
        const bLat = sp.vehicleBbox.reduce((sum, p) => sum + p.lat, 0) / sp.vehicleBbox.length;
        const bLng = sp.vehicleBbox.reduce((sum, p) => sum + p.lng, 0) / sp.vehicleBbox.length;
        const cosLat = Math.cos((sp.lat * Math.PI) / 180);
        const ownMeters = Math.hypot((bLat - sp.lat) * 111320, (bLng - sp.lng) * 111320 * cosLat);
        const sitsInsideDifferentFreeBay =
          sp.status !== 'free' &&
          ownMeters > 7 &&
          visibleBays.some(
            (other) =>
              other.id !== sp.id &&
              other.status === 'free' &&
              typeof other.lat === 'number' &&
              typeof other.lng === 'number' &&
              Math.hypot((bLat - other.lat) * 111320, (bLng - other.lng) * 111320 * cosLat) < 4.5
          );
        if (ownMeters <= 25 && !sitsInsideDifferentFreeBay) {
          const isRestrictedBay = (sp.type as string) === 'Restricted';
          const polyStroke = isRestrictedBay
            ? '#E11D48'
            : sp.status !== 'free'
              ? dotColor
              : sp.type === 'EV'
                ? '#10B981'
                : sp.type === 'POD'
                  ? '#06B6D4'
                  : sp.type === 'Premium'
                    ? '#F59E0B'
                    : '#0054A6';
          const bboxPoly = L.polygon(
            sp.vehicleBbox.map((c) => [c.lat, c.lng] as [number, number]),
            {
              pane: 'bayHitPane',
              color: polyStroke,
              weight: isRestrictedBay ? 2.6 : 2.2,
              dashArray: isRestrictedBay ? '5, 4' : undefined,
              fillColor: polyStroke,
              fillOpacity: isRestrictedBay ? 0.34 : sp.status !== 'free' ? 0.28 : 0.2,
            }
          )
            .bindTooltip(slotTipHtml, slotTooltipOpts)
            .addTo(layer);
          bboxPoly.on('mouseover', () => {
            bboxPoly.setStyle({ weight: 3.2, fillOpacity: 0.45 });
            bboxPoly.bringToFront();
          });
          bboxPoly.on('mouseout', () => {
            bboxPoly.setStyle({
              weight: isRestrictedBay ? 2.6 : 2.2,
              fillOpacity: isRestrictedBay ? 0.34 : sp.status !== 'free' ? 0.28 : 0.2,
            });
          });
          bboxPoly.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectSpaceRef.current(sp.id);
          });
        }
      }
      const cm = L.circleMarker([sp.lat, sp.lng], {
        pane: 'bayHitPane',
        radius: zoomLevel >= 19 ? 4.8 : 3.8,
        color: '#FFFFFF',
        weight: 1.4,
        fillColor: dotColor,
        fillOpacity: 0.96,
      })
        .bindTooltip(slotTipHtml, slotTooltipOpts)
        .addTo(layer);
      cm.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectSpaceRef.current(sp.id);
      });
    }

    // Highlighted Vehicle Slot — Blue Park Sign ("P") Balloon-on-a-Stick Pin
    if (highlightedSpaceId) {
      const targetSp = spaces.find(
        (s) =>
          (s.id === highlightedSpaceId || s.code === highlightedSpaceId) &&
          typeof s.lat === 'number' &&
          typeof s.lng === 'number'
      );
      if (targetSp && typeof targetSp.lat === 'number' && typeof targetSp.lng === 'number') {
        const isTargetRestricted = (targetSp.type as string) === 'Restricted';
        const pinPrimary = isTargetRestricted ? '#E11D48' : '#0054A6';
        const pinGrad = isTargetRestricted
          ? 'linear-gradient(145deg,#F43F5E 0%,#E11D48 65%,#9F1239 100%)'
          : 'linear-gradient(145deg,#0EA5E9 0%,#0054A6 65%,#0B3C6D 100%)';
        const pinIconGlyph = isTargetRestricted ? '⊘' : 'P';
        const pinLabelText = isTargetRestricted
          ? `${escapeHtml(targetSp.code)} · NO PARKING`
          : escapeHtml(targetSp.code);
        const pinHtml = `
          <div style="position:relative;width:110px;height:96px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;pointer-events:auto;cursor:pointer;">
            <style>
              @keyframes saaedPinBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
              @keyframes saaedPinPulse { 0% { transform: scale(0.75); opacity: 0.9; } 100% { transform: scale(2.1); opacity: 0; } }
            </style>
            <div style="display:flex;flex-direction:column;align-items:center;animation:saaedPinBob 1.8s ease-in-out infinite;filter:drop-shadow(0 6px 12px rgba(15,23,42,0.45));">
              <div style="width:36px;height:36px;border-radius:12px;background:${pinGrad};border:2.5px solid #FFFFFF;display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:'Plus Jakarta Sans',sans-serif;font-weight:900;font-size:18px;letter-spacing:-0.02em;line-height:1;">
                ${pinIconGlyph}
              </div>
              <div style="margin-top:2px;padding:2px 7px;border-radius:9999px;background:${isTargetRestricted ? '#9F1239' : '#0F2942'};border:1.5px solid #FFFFFF;color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:800;white-space:nowrap;box-shadow:0 3px 8px rgba(15,23,42,0.4);">
                ${pinLabelText}
              </div>
              <div style="width:3px;height:28px;background:${pinGrad};border-radius:9999px;box-shadow:0 0 0 1px rgba(255,255,255,0.85);"></div>
            </div>
            <div style="position:relative;width:12px;height:12px;margin-top:-2px;display:flex;align-items:center;justify-content:center;">
              <span style="position:absolute;inset:0;border-radius:9999px;background:${pinPrimary};animation:saaedPinPulse 1.6s ease-out infinite;"></span>
              <span style="position:relative;width:9px;height:9px;border-radius:9999px;background:${pinPrimary};border:2px solid #FFFFFF;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></span>
            </div>
          </div>
        `;
        const pinMarker = L.marker([targetSp.lat, targetSp.lng], {
          zIndexOffset: 5000,
          icon: L.divIcon({
            className: 'saaed-located-vehicle-pin',
            html: pinHtml,
            iconSize: [110, 96],
            iconAnchor: [55, 90],
          }),
        })
          .bindTooltip(buildSlotTooltipHtml(targetSp), slotTooltipOpts)
          .addTo(layer);
        pinMarker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectSpaceRef.current(targetSp.id);
        });
      }
    }

    // Clickable Live Fleet Assets (3D Human Inspector, 3D ANPR Patrol SUV & 3D Robot) on Google Maps
    for (const asset of mapAssets) {
      if (!Number.isFinite(asset.lat) || !Number.isFinite(asset.lng)) continue;
      const statusDot =
        asset.status === 'available' || asset.status === 'patrolling' || asset.status === 'idle'
          ? '#10B981'
          : '#F59E0B';

      let assetHtml = '';
      let iconSize: [number, number] = [44, 48];
      let iconAnchor: [number, number] = [22, 44];

      if (asset.kind === 'inspector') {
        // Unified Studio 3D Human Uniformed Inspector Pin — Royal Blue Circle Border
        assetHtml = `
          <div style="position:relative;width:46px;height:52px;display:flex;flex-direction:column;align-items:center;cursor:pointer;filter:drop-shadow(0 6px 12px rgba(0,84,166,0.38));">
            <div style="position:relative;width:42px;height:42px;border-radius:9999px;background:#FFFFFF;border:3px solid #0054A6;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:1px;">
              <img src="/assets/icons/dispatch-inspector-3d.png?v=1" alt="Inspector" style="width:100%;height:100%;object-fit:cover;border-radius:9999px;" />
              <span style="position:absolute;top:-2px;right:-2px;width:11px;height:11px;border-radius:9999px;background:${statusDot};border:2px solid #FFFFFF;"></span>
            </div>
            <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #0054A6;margin-top:-1px;"></div>
          </div>
        `;
        iconSize = [46, 52];
        iconAnchor = [23, 51];
      } else if (asset.kind === 'patrol') {
        // Studio 3D ANPR Patrol SUV Pin — Distinct Violet/Purple Circle Border
        assetHtml = `
          <div style="position:relative;width:46px;height:52px;display:flex;flex-direction:column;align-items:center;cursor:pointer;filter:drop-shadow(0 6px 12px rgba(124,58,237,0.42));">
            <div style="position:relative;width:42px;height:42px;border-radius:9999px;background:#FFFFFF;border:3px solid #7C3AED;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:3px;">
              <img src="/assets/icons/dispatch-patrol-3d.png?v=3" alt="Patrol" style="width:100%;height:100%;object-fit:contain;" />
              <span style="position:absolute;top:-2px;right:-2px;width:11px;height:11px;border-radius:9999px;background:${statusDot};border:2px solid #FFFFFF;"></span>
            </div>
            <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #7C3AED;margin-top:-1px;"></div>
          </div>
        `;
        iconSize = [46, 52];
        iconAnchor = [23, 51];
      } else {
        // Real Studio 3D Autonomous Robot Pin — Emerald Circle Border
        assetHtml = `
          <div style="position:relative;width:46px;height:52px;display:flex;flex-direction:column;align-items:center;cursor:pointer;filter:drop-shadow(0 6px 12px rgba(16,185,129,0.4));">
            <div style="position:relative;width:42px;height:42px;border-radius:9999px;background:#FFFFFF;border:3px solid #10B981;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:3px;">
              <img src="/assets/icons/dispatch-robot-3d.png?v=2" alt="Robot" style="width:100%;height:100%;object-fit:contain;" />
              <span style="position:absolute;top:-2px;right:-2px;width:11px;height:11px;border-radius:9999px;background:${statusDot};border:2px solid #FFFFFF;"></span>
            </div>
            <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #10B981;margin-top:-1px;"></div>
          </div>
        `;
        iconSize = [46, 52];
        iconAnchor = [23, 51];
      }

      const assetMarker = L.marker([asset.lat, asset.lng], {
        zIndexOffset: 2200,
        icon: L.divIcon({
          className: 'saaed-map-asset-pin',
          html: assetHtml,
          iconSize,
          iconAnchor,
        }),
      })
        .bindTooltip(
          `<div style="padding:5px 8px;font-family:'Plus Jakarta Sans',sans-serif;font-size:11px;"><strong>${escapeHtml(asset.name)}</strong> (${escapeHtml(asset.status)}${typeof asset.batteryPct === 'number' ? ` · ${asset.batteryPct}%` : ''})<br/><span style="color:#38BDF8;font-weight:700;">${isAr ? 'اضغط لإسناد مهمة' : 'Click to assign task'}</span></div>`,
          slotTooltipOpts
        )
        .addTo(layer);
      assetMarker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectAssetRef.current?.({
          kind: asset.kind,
          id: asset.id,
          name: asset.name,
          zoneId: asset.zoneId,
        });
      });
    }
  }, [zones, spaces, entities, focusedZoneId, highlightedSpaceId, mapAssets, hiddenSet, zoomLevel, isAr]);

  // Smoothly fly & zoom to the located vehicle slot when highlightedSpaceId changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !highlightedSpaceId) return;
    const targetSp = spaces.find(
      (s) =>
        (s.id === highlightedSpaceId || s.code === highlightedSpaceId) &&
        typeof s.lat === 'number' &&
        typeof s.lng === 'number'
    );
    if (targetSp && typeof targetSp.lat === 'number' && typeof targetSp.lng === 'number') {
      const timer = window.setTimeout(() => {
        try {
          map.flyTo([targetSp.lat!, targetSp.lng!], Math.max(map.getZoom(), 20), { duration: 0.45 });
        } catch {
          // ignore if map not ready
        }
      }, 180);
      return () => window.clearTimeout(timer);
    }
  }, [highlightedSpaceId, spaces, focusedZoneId]);

  // Smart subtle grey surroundings spotlight mask — softly dims outside areas so parking zones & slots pop into focus
  useEffect(() => {
    const maskGroup = focusMaskRef.current;
    if (!maskGroup) return;
    maskGroup.clearLayers();

    const targetZones =
      focusedZoneId !== 'ALL' ? zones.filter((z) => z.id === focusedZoneId) : zones;
    if (!targetZones.length) return;

    const buildRoundedRing = (
      minLat: number,
      maxLat: number,
      minLng: number,
      maxLng: number,
      padLat: number,
      padLng: number
    ): [number, number][] => {
      const s = minLat - padLat;
      const n = maxLat + padLat;
      const w = minLng - padLng;
      const e = maxLng + padLng;
      const rLat = Math.min((n - s) * 0.16, padLat * 0.9);
      const rLng = Math.min((e - w) * 0.16, padLng * 0.9);
      // Clockwise ring with smooth chamfered/rounded corners (valid Leaflet hole)
      return [
        [n, w + rLng],
        [n, e - rLng],
        [n - rLat * 0.35, e - rLng * 0.35],
        [n - rLat, e],
        [s + rLat, e],
        [s + rLat * 0.35, e - rLng * 0.35],
        [s, e - rLng],
        [s, w + rLng],
        [s + rLat * 0.35, w + rLng * 0.35],
        [s + rLat, w],
        [n - rLat, w],
        [n - rLat * 0.35, w + rLng * 0.35],
      ];
    };

    const rawBoxes: Array<{ minLat: number; maxLat: number; minLng: number; maxLng: number }> = [];

    for (const z of targetZones) {
      let minLat = Number.POSITIVE_INFINITY;
      let maxLat = Number.NEGATIVE_INFINITY;
      let minLng = Number.POSITIVE_INFINITY;
      let maxLng = Number.NEGATIVE_INFINITY;

      const pushPt = (lat: number, lng: number) => {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      };

      if (z.polygon?.length) {
        for (const p of z.polygon) pushPt(p.lat, p.lng);
      }
      for (const sp of spaces) {
        if (sp.zoneId === z.id && typeof sp.lat === 'number' && typeof sp.lng === 'number') {
          pushPt(sp.lat, sp.lng);
        }
      }
      if (z.gpkgLayers?.length) {
        for (const gl of z.gpkgLayers) {
          for (const feat of gl.features) {
            for (const pt of feat.coords) pushPt(pt.lat, pt.lng);
          }
        }
      }
      if (!Number.isFinite(minLat) && typeof z.lat === 'number' && typeof z.lng === 'number') {
        pushPt(z.lat - 0.00045, z.lng - 0.00055);
        pushPt(z.lat + 0.00045, z.lng + 0.00055);
      }
      if (!Number.isFinite(minLat)) continue;
      rawBoxes.push({ minLat, maxLat, minLng, maxLng });
    }

    // Merge any boxes whose padded spotlight halos would touch or overlap (prevents SVG evenodd inversion)
    const mergedBoxes: typeof rawBoxes = [];
    const mergeMarginLat = 0.0006;
    const mergeMarginLng = 0.0008;
    for (const box of rawBoxes) {
      let cur = { ...box };
      let merged = true;
      while (merged) {
        merged = false;
        for (let i = mergedBoxes.length - 1; i >= 0; i--) {
          const other = mergedBoxes[i];
          const overlaps =
            cur.minLat - mergeMarginLat <= other.maxLat + mergeMarginLat &&
            cur.maxLat + mergeMarginLat >= other.minLat - mergeMarginLat &&
            cur.minLng - mergeMarginLng <= other.maxLng + mergeMarginLng &&
            cur.maxLng + mergeMarginLng >= other.minLng - mergeMarginLng;
          if (overlaps) {
            cur = {
              minLat: Math.min(cur.minLat, other.minLat),
              maxLat: Math.max(cur.maxLat, other.maxLat),
              minLng: Math.min(cur.minLng, other.minLng),
              maxLng: Math.max(cur.maxLng, other.maxLng),
            };
            mergedBoxes.splice(i, 1);
            merged = true;
          }
        }
      }
      mergedBoxes.push(cur);
    }

    const innerHoles: [number, number][][] = [];
    const outerHoles: [number, number][][] = [];

    for (const box of mergedBoxes) {
      const latSpan = Math.max(0.00025, box.maxLat - box.minLat);
      const lngSpan = Math.max(0.00035, box.maxLng - box.minLng);
      const innerPadLat = Math.max(0.00014, Math.min(0.00032, latSpan * 0.14));
      const innerPadLng = Math.max(0.0002, Math.min(0.00046, lngSpan * 0.14));
      const outerPadLat = innerPadLat + 0.00014;
      const outerPadLng = innerPadLng + 0.0002;

      innerHoles.push(
        buildRoundedRing(box.minLat, box.maxLat, box.minLng, box.maxLng, innerPadLat, innerPadLng)
      );
      outerHoles.push(
        buildRoundedRing(box.minLat, box.maxLat, box.minLng, box.maxLng, outerPadLat, outerPadLng)
      );
    }

    if (!innerHoles.length) return;

    const worldOuter: [number, number][] = [
      [85, -180],
      [85, 180],
      [-85, 180],
      [-85, -180],
    ];

    // Tier 1: Soft outer slate-grey veil across surrounding city blocks
    L.polygon([worldOuter, ...outerHoles], {
      pane: 'focusMaskPane',
      stroke: false,
      fillColor: '#475569',
      fillOpacity: mapMode === 'sat' ? 0.24 : 0.15,
      interactive: false,
    }).addTo(maskGroup);

    // Tier 2: Inner feathered grey veil framing the parking area perimeter cleanly
    L.polygon([worldOuter, ...innerHoles], {
      pane: 'focusMaskPane',
      stroke: false,
      fillColor: '#64748B',
      fillOpacity: mapMode === 'sat' ? 0.18 : 0.12,
      interactive: false,
    }).addTo(maskGroup);

    // Subtle crisp focus frame tracing each spotlighted parking area
    for (const hole of innerHoles) {
      L.polygon(hole, {
        pane: 'focusMaskPane',
        color: mapMode === 'sat' ? '#E2E8F0' : '#94A3B8',
        weight: 1.25,
        opacity: mapMode === 'sat' ? 0.48 : 0.55,
        dashArray: '5 5',
        fill: false,
        interactive: false,
      }).addTo(maskGroup);
    }
  }, [zones, spaces, focusedZoneId, mapMode]);

  // Render imported GeoPackage vector layers (aisles, sensor poles, buildings, clickable parking slots) onto live Geo Map
  useEffect(() => {
    const gpkgGroup = gpkgOverlayRef.current;
    if (!gpkgGroup) return;
    gpkgGroup.clearLayers();

    const firstSlotsKeyByZone = new Map<string, string>();
    for (const item of activeGpkgLayers) {
      const zId = item.key.split(':')[0];
      if (item.layer.role === 'slots' && !firstSlotsKeyByZone.has(zId)) {
        firstSlotsKeyByZone.set(zId, item.key);
      }
    }

    for (const item of activeGpkgLayers) {
      if (hiddenSet.has(item.key)) continue;
      const { zoneCode, layer } = item;
      const zoneId = item.key.split(':')[0];
      const zoneSpaces = spaces.filter((s) => s.zoneId === zoneId);
      const isPrimaryFocusedSlots =
        layer.role === 'slots' &&
        (focusedZoneId === zoneId || (focusedZoneId === 'ALL' && zones.length === 1)) &&
        firstSlotsKeyByZone.get(zoneId) === item.key &&
        zoneSpaces.some((s) => typeof s.lat === 'number' && typeof s.lng === 'number');

      const findSpaceForSlotFeature = (feat: ZoneGpkgLayer['features'][number]) => {
        const candidates = [
          feat.label,
          feat.props?.id,
          feat.props?.slot_id,
          feat.props?.name,
          feat.props?.code,
        ]
          .filter((v): v is string | number => v !== undefined && v !== null)
          .map((v) => String(v).trim().toUpperCase());

        if (candidates.length > 0) {
          const exact = zoneSpaces.find((sp) => {
            const ids = [sp.id, sp.code, sp.rmsSlotId]
              .filter(Boolean)
              .map((s) => String(s).trim().toUpperCase());
            return candidates.some((c) => ids.includes(c));
          });
          if (exact) return exact;
        }

        if (feat.coords.length >= 3) {
          const inside = zoneSpaces.find(
            (sp) =>
              typeof sp.lat === 'number' &&
              typeof sp.lng === 'number' &&
              isPointInPolygon({ lat: sp.lat, lng: sp.lng }, feat.coords)
          );
          if (inside) return inside;

          const cLat = feat.coords.reduce((sum, p) => sum + p.lat, 0) / feat.coords.length;
          const cLng = feat.coords.reduce((sum, p) => sum + p.lng, 0) / feat.coords.length;
          let best: ParkingSpace | undefined;
          let bestDist = 0.00014; // ~14m tolerance
          for (const sp of zoneSpaces) {
            if (typeof sp.lat !== 'number' || typeof sp.lng !== 'number') continue;
            const d = Math.hypot(sp.lat - cLat, sp.lng - cLng);
            if (d < bestDist) {
              bestDist = d;
              best = sp;
            }
          }
          return best;
        }
        return undefined;
      };

      for (const feat of layer.features) {
        const attrText = feat.props
          ? Object.entries(feat.props)
              .slice(0, 3)
              .map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(String(v))}`)
              .join(' · ')
          : '';
        const tip = `<strong>${escapeHtml(zoneCode)} · ${escapeHtml(layer.tableName)}</strong>${
          feat.label ? ` · ${escapeHtml(feat.label)}` : ''
        }${attrText ? `<br/><span style="opacity:.85">${attrText}</span>` : ''}`;

        if (feat.kind === 'polygon' && feat.coords.length >= 3) {
          const isSlotLayer = layer.role === 'slots';
          const matchedSpace = isSlotLayer ? findSpaceForSlotFeature(feat) : undefined;

          if (isSlotLayer && matchedSpace) {
            const statusCfg =
              matchedSpace.status === 'free'
                ? { slot: '#10B981', text: '#6EE7B7', label: isAr ? 'شاغر' : 'Free' }
                : matchedSpace.status === 'violation'
                  ? {
                      slot: '#E11D48',
                      text: '#FDA4AF',
                      label:
                        matchedSpace.paymentStatus === 'expired'
                          ? isAr
                            ? 'تذكرة منتهية · مخالفة'
                            : 'Expired · Violation'
                          : isAr
                            ? 'مخالفة'
                            : 'Violation',
                    }
                  : matchedSpace.paymentStatus === 'expired'
                    ? { slot: '#EA580C', text: '#FDBA74', label: isAr ? 'تذكرة منتهية' : 'Expired Ticket' }
                    : matchedSpace.status === 'awaiting_review'
                      ? { slot: '#F59E0B', text: '#FCD34D', label: isAr ? 'قيد المراجعة' : 'Awaiting Review' }
                      : matchedSpace.paymentStatus === 'grace_period'
                        ? { slot: '#F59E0B', text: '#FCD34D', label: isAr ? 'فترة السماح' : 'Grace Period' }
                        : { slot: '#0284C7', text: '#7DD3FC', label: isAr ? 'مشغول · مدفوع' : 'Occupied · Paid' };
            const rmsTag =
              matchedSpace.rmsSlotId && matchedSpace.rmsSlotId !== matchedSpace.code
                ? `<span style="font-family:'JetBrains Mono',monospace;font-size:9.5px;color:#94A3B8">· ${escapeHtml(matchedSpace.rmsSlotId)}</span>`
                : '';
            const secondRow =
              matchedSpace.status !== 'free' && matchedSpace.plate
                ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:5px;padding-top:5px;border-top:1px solid rgba(148,163,184,0.2)">
                     <span style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:800;letter-spacing:0.03em;color:#FFFFFF;background:rgba(255,255,255,0.1);padding:2px 6px;border-radius:6px">${escapeHtml(matchedSpace.plate)}</span>
                     <span style="font-size:10px;color:#CBD5E1;font-weight:600">${escapeHtml(matchedSpace.type)}</span>
                   </div>`
                : `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:4px;font-size:10px;color:#94A3B8;font-weight:600">
                     <span>${escapeHtml(matchedSpace.type)}</span>
                     <span style="color:#CBD5E1">${isAr ? 'اضغط للتفاصيل' : 'Click to inspect'}</span>
                   </div>`;
            const slotTipHtml = `<div dir="${isAr ? 'rtl' : 'ltr'}" style="padding:7px 11px;min-width:148px;font-family:'Plus Jakarta Sans','Cairo',sans-serif">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
                <div style="display:inline-flex;align-items:center;gap:6px">
                  <span style="width:8px;height:8px;border-radius:9999px;background:${statusCfg.slot};box-shadow:0 0 0 2px rgba(255,255,255,0.22);display:inline-block;flex-shrink:0"></span>
                  <span style="font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:800;color:#FFFFFF">${escapeHtml(matchedSpace.code)}</span>
                  ${rmsTag}
                </div>
                <span style="font-size:10px;font-weight:800;color:${statusCfg.text};letter-spacing:0.02em">${statusCfg.label}</span>
              </div>
              ${secondRow}
            </div>`;
            const slotPoly = L.polygon(
              feat.coords.map((p) => [p.lat, p.lng] as [number, number]),
              {
                pane: 'baySlotsPane',
                color: statusCfg.slot,
                weight: 2.2,
                fillColor: statusCfg.slot,
                fillOpacity: 0.24,
                interactive: true,
              }
            )
              .bindTooltip(slotTipHtml, {
                pane: 'slotTooltipPane',
                direction: 'top',
                offset: [0, -8],
                opacity: 1,
                className: 'saaed-slot-tooltip',
              })
              .addTo(gpkgGroup);

            slotPoly.on('mouseover', () => {
              slotPoly.setStyle({ weight: 3.2, fillOpacity: 0.44 });
              slotPoly.bringToFront();
            });
            slotPoly.on('mouseout', () => {
              slotPoly.setStyle({ weight: 2.2, fillOpacity: 0.24 });
            });
            slotPoly.on('click', (e) => {
              L.DomEvent.stopPropagation(e);
              onSelectSpaceRef.current(matchedSpace.id);
            });
          } else {
            const tblLower = layer.tableName.toLowerCase();
            const isRestricted =
              /restrict|no_park|forbid|hydrant|fire|prohibit/i.test(tblLower) ||
              Boolean(feat.props?.reason);
            const isWalkable = /walk|pedest|cross|sidewalk/i.test(tblLower);
            const isSubZone = /parking_zone|subzone/i.test(tblLower);
            const isBoundary = layer.role === 'boundary';
            const isContainerOverlay =
              !isRestricted && (isBoundary || isSubZone || /boundary/i.test(tblLower));

            const strokeColor = isRestricted
              ? '#64748B'
              : isWalkable
                ? '#0D9488'
                : isSubZone
                  ? '#4F46E5'
                  : layer.colorHex || '#0284C7';

            const poly = L.polygon(
              feat.coords.map((p) => [p.lat, p.lng] as [number, number]),
              {
                pane: 'gpkgVectorPane',
                color: strokeColor,
                weight: isRestricted ? 2.4 : isBoundary || isSubZone ? 2.2 : 1.8,
                dashArray: isRestricted ? '6 4' : isWalkable ? '4 4' : isSubZone ? '8 5' : undefined,
                fillColor: isRestricted ? '#94A3B8' : strokeColor,
                fillOpacity: isRestricted ? 0.3 : isWalkable ? 0.18 : isSubZone ? 0.06 : 0.14,
                interactive: !isContainerOverlay,
              }
            )
              .bindTooltip(tip, { direction: 'top', opacity: 1, className: 'saaed-map-tooltip' })
              .addTo(gpkgGroup);

            // Render crisp map badge for Restricted Zones (Shipment / Fire Hydrant) and Sub-Zones (PZ_1..PZ_5)
            const cLat = feat.coords.reduce((s, p) => s + p.lat, 0) / feat.coords.length;
            const cLng = feat.coords.reduce((s, p) => s + p.lng, 0) / feat.coords.length;
            if (isRestricted) {
              const reasonRaw = String(feat.props?.reason || 'Restricted').replace(/_/g, ' ');
              const tagText = `${feat.label || 'RZ'} · ${reasonRaw}`;
              const cleanFeatLabel = String(feat.label || '').trim().toUpperCase();
              const restrictedSpacesInZone = zoneSpaces.filter((s) => s.type === 'Restricted');
              let matchedRestricted = restrictedSpacesInZone.find(
                (s) =>
                  cleanFeatLabel &&
                  (s.code.toUpperCase() === cleanFeatLabel || s.id.toUpperCase().endsWith(cleanFeatLabel))
              );
              if (!matchedRestricted && restrictedSpacesInZone.length > 0) {
                // Nearest Restricted space by lat/lng fallback
                matchedRestricted = restrictedSpacesInZone.reduce((best, cur) => {
                  const dBest = Math.hypot((best.lat ?? cLat) - cLat, (best.lng ?? cLng) - cLng);
                  const dCur = Math.hypot((cur.lat ?? cLat) - cLat, (cur.lng ?? cLng) - cLng);
                  return dCur < dBest ? cur : best;
                }, restrictedSpacesInZone[0]);
              }

              const triggerRestrictedClick = (e: L.LeafletMouseEvent) => {
                L.DomEvent.stopPropagation(e);
                if (matchedRestricted) {
                  onSelectSpaceRef.current(matchedRestricted.id);
                } else if (cleanFeatLabel) {
                  onSelectSpaceRef.current(cleanFeatLabel);
                }
              };

              poly.on('mouseover', () => {
                poly.setStyle({ weight: 3.2, fillOpacity: 0.45 });
              });
              poly.on('mouseout', () => {
                poly.setStyle({ weight: 2.4, fillOpacity: 0.3 });
              });
              poly.on('click', triggerRestrictedClick);

              const rIcon = L.divIcon({
                className: '',
                iconSize: [110, 20],
                iconAnchor: [55, 10],
                html: `<div style="display:inline-flex;align-items:center;justify-content:center;gap:3px;padding:2px 6px;border-radius:6px;background:rgba(71,85,105,0.92);color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:800;white-space:nowrap;box-shadow:0 2px 8px rgba(51,65,85,0.35);border:1px solid rgba(255,255,255,0.65);cursor:pointer;">${escapeHtml(tagText)}</div>`,
              });
              const rMarker = L.marker([cLat, cLng], { icon: rIcon, pane: 'gpkgMarkerPane', interactive: true })
                .bindTooltip(tip, { direction: 'top', opacity: 1, className: 'saaed-map-tooltip' })
                .addTo(gpkgGroup);
              rMarker.on('click', triggerRestrictedClick);
            }
            void poly;
          }
        } else if (feat.kind === 'polyline' && feat.coords.length >= 2) {
          const latlngs = feat.coords.map((p) => [p.lat, p.lng] as [number, number]);
          L.polyline(latlngs, {
            pane: 'gpkgVectorPane',
            color: '#FFFFFF',
            weight: layer.role === 'aisles' ? 5.6 : 4.6,
            opacity: 0.65,
            interactive: false,
          }).addTo(gpkgGroup);
          L.polyline(latlngs, {
            pane: 'gpkgVectorPane',
            color: layer.colorHex,
            weight: layer.role === 'aisles' ? 3.4 : 2.6,
            opacity: 0.96,
            dashArray: layer.role === 'aisles' ? '9 5' : undefined,
            interactive: false,
          }).addTo(gpkgGroup);
        } else if (feat.kind === 'point' && feat.coords[0]) {
          // If live status bays are already shown for this focused zone, avoid double-drawing primary slot dots
          if (isPrimaryFocusedSlots) continue;
          const pt = feat.coords[0];
          if (layer.role === 'cameras') {
            const camIcon = L.divIcon({
              className: '',
              iconSize: [24, 24],
              iconAnchor: [12, 12],
              html: `<div style="width:24px;height:24px;border-radius:8px;background:#0891B2;border:2px solid #FFFFFF;box-shadow:0 4px 12px rgba(8,145,178,0.45);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:900;">CAM</div>`,
            });
            L.marker([pt.lat, pt.lng], { icon: camIcon, pane: 'gpkgMarkerPane' })
              .bindTooltip(tip, { direction: 'top', opacity: 1, className: 'saaed-map-tooltip' })
              .addTo(gpkgGroup);
          } else if (/dock|station|robot|charger/i.test(layer.tableName) || String(feat.props?.type || '').toLowerCase() === 'dock') {
            const dockLabel = feat.label || 'DOCK';
            const dockIcon = L.divIcon({
              className: '',
              iconSize: [74, 24],
              iconAnchor: [37, 12],
              html: `<div style="display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:3px 7px;border-radius:8px;background:linear-gradient(135deg,#4F46E5,#0284C7);border:2px solid #FFFFFF;box-shadow:0 4px 14px rgba(79,70,229,0.5);color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:9.5px;font-weight:900;white-space:nowrap;">⚡ ${escapeHtml(dockLabel)}</div>`,
            });
            L.marker([pt.lat, pt.lng], { icon: dockIcon, pane: 'gpkgMarkerPane' })
              .bindTooltip(tip, { direction: 'top', opacity: 1, className: 'saaed-map-tooltip' })
              .addTo(gpkgGroup);
          } else if (layer.role === 'slots') {
            L.circleMarker([pt.lat, pt.lng], {
              pane: 'gpkgMarkerPane',
              radius: 4.2,
              color: '#FFFFFF',
              weight: 1.4,
              fillColor: layer.colorHex,
              fillOpacity: 0.96,
            })
              .bindTooltip(tip, { direction: 'top', opacity: 1, className: 'saaed-map-tooltip' })
              .addTo(gpkgGroup);
          }
        }
      }
    }
  }, [activeGpkgLayers, hiddenSet, focusedZoneId, spaces, zones, isAr]);

  // Pan/fit tightly onto active parking area whenever selected zone OR zone catalog list changes (NEVER snap back on 3s SSE telemetry updates!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const fitKey = `${focusedZoneId}|${zonesIdKey}`;
    if (lastAutoFitKeyRef.current === fitKey) return;
    const isInitialFit = lastAutoFitKeyRef.current === '';
    lastAutoFitKeyRef.current = fitKey;

    const target = computeFocusBoundsRef.current();
    map.invalidateSize(false);
    if (target.bounds && target.bounds.isValid()) {
      map.fitBounds(target.bounds, {
        padding: [36, 36],
        maxZoom: target.maxZoom,
        animate: !isInitialFit,
      });
    } else {
      map.setView(target.center, target.fallbackZoom, { animate: !isInitialFit });
    }
    setZoomLevel(Number(map.getZoom().toFixed(1)));
  }, [focusedZoneId, zonesIdKey, zones]);

  const toggleLiveLayer = (key: string) => {
    setHiddenLayers((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const focusLiveLayer = (item: { key: string; layer: ZoneGpkgLayer }) => {
    if (hiddenSet.has(item.key)) toggleLiveLayer(item.key);
    const map = mapRef.current;
    if (!map || !item.layer.features.length) return;
    const pts: Array<[number, number]> = [];
    for (const f of item.layer.features) {
      for (const c of f.coords) pts.push([c.lat, c.lng]);
    }
    if (!pts.length) return;
    if (pts.length === 1) {
      map.setView(pts[0], 20, { animate: true });
    } else {
      map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 20, animate: true });
    }
  };

  return (
    <div className={`relative ${className}`}>
      <div className="isolate z-0 w-full h-full">
        <div key="gmaps-epsg3857-network" ref={containerRef} className="w-full h-full" />
      </div>

      {/* GeoPackage / Site-Mapping Layer Inspector Docked Directly Beneath All Zones Bar */}
      {activeGpkgLayers.length > 0 && (
        <div
          className="absolute start-3 z-20 w-[275px] sm:w-[310px] max-w-[calc(100%-96px)]"
          style={{ top: layersTopOffsetPx }}
        >
          <button
            type="button"
            onClick={() => setLayersOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[11px] font-extrabold text-slate-900 dark:text-white shadow-md backdrop-blur-md cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
            <span>
              {isAr
                ? `طبقات الموقع (${activeGpkgLayers.length - hiddenLayers.filter((k) => activeGpkgLayers.some((a) => a.key === k)).length}/${activeGpkgLayers.length})`
                : `Site Layers (${activeGpkgLayers.length - hiddenLayers.filter((k) => activeGpkgLayers.some((a) => a.key === k)).length}/${activeGpkgLayers.length})`}
            </span>
          </button>

          {layersOpen && (
            <div className="mt-1.5 p-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-xl backdrop-blur-md space-y-1.5 max-h-[min(220px,calc(100vh-330px))] overflow-y-auto">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isAr ? 'تحكم بطبقات المسح' : 'Site-Mapping Layers'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setHiddenLayers([])}
                    className="text-[10px] font-bold text-[#0054A6] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {isAr ? 'الكل' : 'Show all'}
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <button
                    type="button"
                    onClick={() => setHiddenLayers(activeGpkgLayers.map((a) => a.key))}
                    className="text-[10px] font-bold text-slate-500 hover:underline cursor-pointer"
                  >
                    {isAr ? 'إخفاء' : 'Hide'}
                  </button>
                </div>
              </div>

              {activeGpkgLayers.map((item) => {
                const { key, zoneCode, layer } = item;
                const isVis = !hiddenSet.has(key);
                const tblLower = layer.tableName.toLowerCase();
                const semanticColor = /restrict|no_park|forbid|hydrant|fire/i.test(tblLower)
                  ? '#64748B'
                  : /walk|pedest|cross/i.test(tblLower)
                    ? '#0D9488'
                    : /parking_zone|subzone/i.test(tblLower)
                      ? '#4F46E5'
                      : /dock|station|robot/i.test(tblLower)
                        ? '#4F46E5'
                        : layer.role === 'slots'
                          ? '#10B981'
                          : layer.colorHex || '#0284C7';
                const ruleTag = /restrict|no_park|forbid|hydrant|fire/i.test(tblLower)
                  ? isAr ? 'ممنوع الوقوف' : 'No-Parking Rule'
                  : /walk|pedest|cross/i.test(tblLower)
                    ? isAr ? 'ممر مشاة' : 'Pedestrian'
                    : /dock|station|robot/i.test(tblLower)
                      ? isAr ? 'محطة شحن' : 'Robot Dock'
                      : /parking_zone|subzone/i.test(tblLower)
                        ? isAr ? 'مناطق فرعية' : 'Sub-Zones'
                        : layer.role === 'slots'
                          ? isAr ? 'المواقف' : 'Parking Bays'
                          : layer.geometryType;
                return (
                  <div
                    key={key}
                    className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-xl border text-[10.5px] ${
                      isVis
                        ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700'
                        : 'bg-slate-100/50 dark:bg-slate-900/50 border-slate-200/40 dark:border-slate-800 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${semanticColor}20`,
                          color: semanticColor,
                        }}
                      >
                        {layer.role === 'cameras' ? (
                          <Camera className="w-3 h-3" />
                        ) : layer.role === 'aisles' || layer.geometryType.includes('LINE') ? (
                          <Spline className="w-3 h-3" />
                        ) : layer.geometryType.includes('POLYGON') || layer.role === 'boundary' ? (
                          <Pentagon className="w-3 h-3" />
                        ) : (
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: semanticColor }}
                          />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-900 dark:text-white truncate">
                          {focusedZoneId === 'ALL' ? `${zoneCode} · ` : ''}
                          {layer.tableName}
                        </div>
                        <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-mono truncate">
                          {layer.featureCount}× · {ruleTag}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => focusLiveLayer(item)}
                        title="Zoom to layer"
                        className="w-5.5 h-5.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <Crosshair className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLiveLayer(key)}
                        title={isVis ? 'Hide layer' : 'Show layer'}
                        className={`w-5.5 h-5.5 rounded-md flex items-center justify-center cursor-pointer ${
                          isVis
                            ? 'bg-[#0054A6] text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {isVis ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Bottom-Right Live Google Maps Zoom (Z3..Z22) + Clear Streets / Satellite Switcher (Always on Top) */}
      <div className="absolute bottom-3 end-3 z-[450] flex items-center gap-1.5">
        <span className="px-2 py-1 rounded-xl bg-slate-900/88 text-white font-mono text-[10px] font-bold tabular-nums shadow-sm">
          Z{zoomLevel}/22
        </span>
        <div
          role="group"
          aria-label={isAr ? 'نوع الخريطة' : 'Map view type'}
          className="inline-flex items-center p-0.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-sm"
        >
          <button
            type="button"
            onClick={() => setMapMode('map')}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
              mapMode === 'map'
                ? 'bg-[#0054A6] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
            title={isAr ? 'خريطة الشوارع' : 'Google Streets'}
          >
            {isAr ? 'خريطة' : 'Map'}
          </button>
          <button
            type="button"
            onClick={() => setMapMode('sat')}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              mapMode === 'sat'
                ? 'bg-[#0054A6] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
            title={isAr ? 'عرض القمر الصناعي' : 'Google Satellite View'}
          >
            <Satellite className="w-3.5 h-3.5" />
            <span>{isAr ? 'قمر صناعي' : 'Satellite'}</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          className="w-8 h-8 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-sm shadow-sm cursor-pointer"
          title="Zoom in (up to 22x)"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          className="w-8 h-8 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-sm shadow-sm cursor-pointer"
          title="Zoom out"
        >
          -
        </button>
        <button
          type="button"
          onClick={() => {
            if (!mapRef.current) return;
            const target = zones.find((z) => z.id === focusedZoneId) || zones[0];
            if (target?.lat && target?.lng) {
              mapRef.current.setView([target.lat, target.lng], 21, { animate: true });
            }
          }}
          className="w-8 h-8 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-sm cursor-pointer"
          title="Max bay-level zoom (21x–22x)"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!mapRef.current) return;
            const target = computeFocusBoundsRef.current();
            if (target.bounds && target.bounds.isValid()) {
              mapRef.current.fitBounds(target.bounds, {
                padding: [36, 36],
                maxZoom: target.maxZoom,
                animate: true,
              });
            } else {
              mapRef.current.setView(target.center, target.fallbackZoom, { animate: true });
            }
          }}
          className="w-8 h-8 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[#0054A6] dark:text-sky-400 flex items-center justify-center shadow-sm cursor-pointer"
          title="Fit all parking zones"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
