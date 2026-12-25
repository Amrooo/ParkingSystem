import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  Coins,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  Layers,
  MapPin,
  Minus,
  Pentagon,
  Plus,
  RotateCcw,
  Ruler,
  Sparkles,
  Spline,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import type {
  EntityType,
  ParkingHubState,
  ParkingZone,
} from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';
import {
  buildAutoFootprint,
  computePolygonAreaSqm,
  haversineMeters,
  ZoneMapPicker,
  type GpkgMapLayer,
  type ImportedSiteSlot,
  type LatLngPoint,
} from './ZoneMapPicker';

export interface CreateZonePayload {
  name: string;
  code: string;
  areaId?: string;
  newArea?: {
    name: string;
    code?: string;
    district?: string;
  };
  category: ParkingZone['category'];
  address: string;
  lat: number;
  lng: number;
  polygon: LatLngPoint[];
  footprintAreaSqm: number;
  tariffPeakAed: number;
  tariffOffPeakAed: number;
  maxDurationHours: number;
  gracePeriodMinutes: number;
  parkingMode?: 'open' | 'closed';
  operatingHoursPerDay?: number;
  requiredScansPerDay?: number;
  allowedPermitTypes?: Array<'Resident Permit' | 'All Zones Permit' | 'Villa Parking' | 'EV Pass' | 'POD Permit'>;
  entityId?: string;
  newEntity?: {
    name: string;
    code?: string;
    type: EntityType;
    revenueSharePct: number;
    contactEmail?: string;
    colorHex: string;
  };
  bayMix: {
    standard: number;
    ev: number;
    pod: number;
    premium: number;
    loading: number;
  };
  importedSlots?: ImportedSiteSlot[];
  gpkgLayers?: GpkgMapLayer[];
  extractedViolations?: Array<{
    plate: string;
    spaceCode?: string;
    violationType: string;
    fineAed?: number;
    note?: string;
    stage?: 'awaiting_review' | 'confirmed';
  }>;
  actor: string;
}

interface ParsedGpkgSlotAnalysis {
  sourceMode:
    | 'point_features'
    | 'polygon_features'
    | 'mixed_features'
    | 'capacity_attribute'
    | 'area_estimate';
  sourceLayers: string[];
  otherAreaLayers: Array<{
    tableName: string;
    role: string;
    featureCount: number;
    geometryType: string;
  }>;
  rawExtractedCount: number;
  typeAttributeFound: boolean;
  typeAttributeKeys: string[];
  explanation: string;
}

interface ParsedGpkgSummary {
  filename: string;
  detectedCrs: string;
  layersCount: number;
  slotCount: number;
  footprintAreaSqm: number;
  bayMix: {
    standard: number;
    ev: number;
    pod: number;
    premium: number;
    loading: number;
  };
  slotAnalysis?: ParsedGpkgSlotAnalysis;
}

interface ParkingAreaBuilderModalProps {
  open: boolean;
  onClose: () => void;
  state: ParkingHubState;
  operatorName: string;
  activeAreaId?: string;
  lang?: Language;
  onCreateZone: (
    payload: CreateZonePayload
  ) => Promise<{ ok: boolean; zoneId?: string; areaId?: string; error?: string }>;
  onCreatedSelectZone?: (zoneId: string, areaId?: string) => void;
}

const ENTITY_TYPES: EntityType[] = [
  'Government Authority',
  'Municipality',
  'Real Estate Developer',
  'Free Zone',
  'Private Operator',
];

const ENTITY_COLORS = ['#0054A6', '#0EA5E9', '#0D9488', '#6366F1', '#059669', '#D97706'];

export function ParkingAreaBuilderModal({
  open,
  onClose,
  state,
  operatorName,
  activeAreaId,
  lang = 'en',
  onCreateZone,
  onCreatedSelectZone,
}: ParkingAreaBuilderModalProps) {
  const isAr = lang === 'ar';
  const entities = state.entities || [];
  const parkingAreas = state.parkingAreas || [];
  const nextIndex = state.zones.length + 1;
  const nextLetter = String.fromCharCode(64 + Math.min(26, nextIndex));
  const defaultCode = `PZ_${nextLetter}${nextIndex}`;

  const [areaMode, setAreaMode] = useState<'new_area' | 'existing_area'>('new_area');
  const [targetAreaId, setTargetAreaId] = useState<string>(
    activeAreaId && activeAreaId !== 'ALL' ? activeAreaId : parkingAreas[0]?.id || 'PA-01'
  );
  const [areaName, setAreaName] = useState('');
  const [areaCode, setAreaCode] = useState('');
  const [areaDistrict, setAreaDistrict] = useState('');

  const [name, setName] = useState('');
  const [code, setCode] = useState(defaultCode);
  const [category, setCategory] = useState<ParkingZone['category']>('Standard');
  const [address, setAddress] = useState('');
  const [customTextDirty, setCustomTextDirty] = useState(false);

  const [mapVisible, setMapVisible] = useState(false);
  const [parcelMode, setParcelMode] = useState<'auto' | 'custom'>('auto');
  const [parcelAngle, setParcelAngle] = useState(0);

  const [pickedCenter, setPickedCenter] = useState<LatLngPoint | null>(null);
  const [bayMix, setBayMix] = useState({
    standard: 10,
    ev: 4,
    pod: 2,
    premium: 2,
    loading: 0,
  });
  const totalBays = bayMix.standard + bayMix.ev + bayMix.pod + bayMix.premium + bayMix.loading;

  const [pickedPolygon, setPickedPolygon] = useState<LatLngPoint[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importedSlots, setImportedSlots] = useState<ImportedSiteSlot[]>([]);
  const [slotDrawEnabled, setSlotDrawEnabled] = useState(false);
  const [slotOrientation, setSlotOrientation] = useState<'vertical' | 'parallel' | 'side'>('vertical');
  const [slotDrawType, setSlotDrawType] = useState<'Standard' | 'EV' | 'POD' | 'Premium' | 'Restricted'>('Standard');
  const [slotDrawAngle, setSlotDrawAngle] = useState<number>(0);

  const buildHandDrawnSlotPolygon = (
    center: LatLngPoint,
    orientation: 'vertical' | 'parallel' | 'side',
    baseAngleDeg: number
  ): LatLngPoint[] => {
    // Realistic UAE parking bay dimensions (meters)
    const widthM = orientation === 'parallel' ? 5.8 : 2.5;
    const heightM = orientation === 'parallel' ? 2.3 : 5.0;
    const effectiveAngleDeg = baseAngleDeg + (orientation === 'side' ? 45 : 0);
    const rad = (effectiveAngleDeg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const mPerLat = 111320;
    const mPerLng = 111320 * Math.cos((center.lat * Math.PI) / 180);
    const hw = widthM / 2;
    const hh = heightM / 2;
    const corners: Array<[number, number]> = [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ];
    return corners.map(([dx, dy]) => {
      const rx = dx * cosA - dy * sinA;
      const ry = dx * sinA + dy * cosA;
      return {
        lat: +(center.lat + ry / mPerLat).toFixed(6),
        lng: +(center.lng + rx / mPerLng).toFixed(6),
      };
    });
  };

  const handleDrawSlotClick = (pt: LatLngPoint) => {
    const prefix =
      slotDrawType === 'EV'
        ? 'EV'
        : slotDrawType === 'POD'
          ? 'PD'
          : slotDrawType === 'Restricted'
            ? 'RZ'
            : slotDrawType === 'Premium'
              ? 'PR'
              : 'PU';
    const nextNum = importedSlots.filter((s) => s.type === slotDrawType).length + 1;
    const code = `${prefix}_${nextNum}`;
    const newSlot: ImportedSiteSlot = {
      code,
      type: slotDrawType,
      lat: pt.lat,
      lng: pt.lng,
      polygon: buildHandDrawnSlotPolygon(pt, slotOrientation, slotDrawAngle),
    };
    setImportedSlots((prev) => [...prev, newSlot]);
  };
  const [gpkgLayers, setGpkgLayers] = useState<GpkgMapLayer[]>([]);
  const [extractedViolations, setExtractedViolations] = useState<
    Array<{
      plate: string;
      spaceCode?: string;
      violationType: string;
      fineAed?: number;
      note?: string;
      stage?: 'awaiting_review' | 'confirmed';
    }>
  >([]);
  const [hiddenLayerNames, setHiddenLayerNames] = useState<string[]>([]);
  const [focusLayerRequest, setFocusLayerRequest] = useState<{
    tableName: string;
    nonce: number;
  } | null>(null);
  const [gpkgSummary, setGpkgSummary] = useState<ParsedGpkgSummary | null>(null);
  const [gpkgLoading, setGpkgLoading] = useState(false);
  const [gpkgError, setGpkgError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    if (activeAreaId && activeAreaId !== 'ALL') {
      setTargetAreaId(activeAreaId);
    } else if (parkingAreas[0]?.id) {
      setTargetAreaId(parkingAreas[0].id);
    }
    setAreaMode('new_area');
    setAreaName('');
    setAreaCode('');
    setAreaDistrict('');
    setName('');
    setCode(defaultCode);
    setCategory('Standard');
    setAddress('');
    setCustomTextDirty(false);
    setMapVisible(false);
    setParcelMode('auto');
    setParcelAngle(0);
    setPickedCenter(null);
    setPickedPolygon([]);
    setBayMix({
      standard: 10,
      ev: 4,
      pod: 2,
      premium: 2,
      loading: 0,
    });
    setImportedSlots([]);
    setGpkgLayers([]);
    setExtractedViolations([]);
    setHiddenLayerNames([]);
    setFocusLayerRequest(null);
    setGpkgSummary(null);
    setGpkgError(null);
    setSubmitError(null);
  }, [open, activeAreaId, parkingAreas, defaultCode]);

  // Keep Auto Parcel dynamically sized & rotated when totalBays or parcelAngle updates after a location is picked
  useEffect(() => {
    if (!pickedCenter || parcelMode !== 'auto') return;
    setPickedPolygon(buildAutoFootprint(pickedCenter, totalBays, parcelAngle));
  }, [parcelMode, pickedCenter, totalBays, parcelAngle]);

  const [tariffPeakAed, setTariffPeakAed] = useState(6);
  const [tariffOffPeakAed, setTariffOffPeakAed] = useState(3);
  const [maxDurationHours, setMaxDurationHours] = useState(4);
  const [gracePeriodMinutes, setGracePeriodMinutes] = useState(10);
  const [allowedPermitTypes, setAllowedPermitTypes] = useState<
    Array<'Resident Permit' | 'All Zones Permit' | 'Villa Parking' | 'EV Pass' | 'POD Permit'>
  >(['Resident Permit', 'All Zones Permit', 'Villa Parking', 'EV Pass', 'POD Permit']);

  // Entity selection vs inline entity creation
  const [createNewEntity, setCreateNewEntity] = useState(false);
  const [parkingMode, setParkingMode] = useState<'open' | 'closed'>('open');
  const [operatingHoursPerDay, setOperatingHoursPerDay] = useState<number>(16);
  const [formStep, setFormStep] = useState<1 | 2 | 3>(1);
  const [selectedEntityId, setSelectedEntityId] = useState<string>(entities[0]?.id || 'ENT-ITC');
  const [newEntName, setNewEntName] = useState('');
  const [newEntCode, setNewEntCode] = useState('');
  const [newEntType, setNewEntType] = useState<EntityType>('Real Estate Developer');
  const [newEntSharePct, setNewEntSharePct] = useState(70);
  const [newEntEmail, setNewEntEmail] = useState('');
  const [newEntColor, setNewEntColor] = useState('#0D9488');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const activeEntityColor = useMemo(() => {
    if (createNewEntity) return newEntColor;
    return entities.find((e) => e.id === selectedEntityId)?.colorHex || '#0054A6';
  }, [createNewEntity, newEntColor, entities, selectedEntityId]);

  const activeSharePct = useMemo(() => {
    if (createNewEntity) return newEntSharePct;
    return entities.find((e) => e.id === selectedEntityId)?.revenueSharePct ?? 70;
  }, [createNewEntity, newEntSharePct, entities, selectedEntityId]);

  // Real-Time Feasibility & Revenue Analysis
  const analysis = useMemo(() => {
    const hasLocationGeometry = Boolean(pickedCenter) || pickedPolygon.length >= 3;
    const polyArea = computePolygonAreaSqm(pickedPolygon);
    const footprintSqm = !hasLocationGeometry
      ? 0
      : polyArea > 0
        ? polyArea
        : totalBays * 34;
    const sqmPerBay =
      hasLocationGeometry && totalBays > 0 ? Math.round(footprintSqm / totalBays) : 0;
    const recommendedBays = hasLocationGeometry
      ? Math.max(2, Math.min(40, Math.round(footprintSqm / 34)))
      : totalBays;

    let nearestDistM = Infinity;
    let nearestCode = '—';
    if (pickedCenter) {
      for (const z of state.zones) {
        const d = haversineMeters(pickedCenter, {
          lat: z.lat ?? 24.4945,
          lng: z.lng ?? 54.3695,
        });
        if (d < nearestDistM) {
          nearestDistM = d;
          nearestCode = z.code;
        }
      }
    }

    const activeCfg =
      state.configs.find((c) => c.id === state.activeConfigId) || state.configs[0];
    const vatFactor = 1 + (activeCfg?.operations.vatPct ?? 5) / 100;
    const blendedRate = tariffPeakAed * 0.65 + tariffOffPeakAed * 0.35;
    const blendedTurnover = 4.6;

    const targetDailyRev = Math.round(totalBays * 0.65 * blendedRate * blendedTurnover * vatFactor);
    const peakDailyRev = Math.round(totalBays * 0.85 * blendedRate * 5.2 * vatFactor);
    const monthlyProjection = targetDailyRev * 30;
    const entityDailyShare = Math.round(targetDailyRev * (activeSharePct / 100));
    const operatorDailyNet = Math.max(0, targetDailyRev - entityDailyShare);

    const evSharePct = totalBays > 0 ? Math.round((bayMix.ev / totalBays) * 100) : 0;
    const podSharePct = totalBays > 0 ? Math.round((bayMix.pod / totalBays) * 100) : 0;

    const densityStatus: 'optimal' | 'tight' | 'undersized' =
      sqmPerBay >= 22 ? 'optimal' : sqmPerBay >= 14 ? 'tight' : 'undersized';

    const overlapWarning =
      Boolean(pickedCenter) && Number.isFinite(nearestDistM) && nearestDistM < 350;

    return {
      hasLocationGeometry,
      footprintSqm,
      sqmPerBay,
      recommendedBays,
      nearestDistM: Number.isFinite(nearestDistM) ? Math.round(nearestDistM) : 0,
      nearestCode,
      targetDailyRev,
      peakDailyRev,
      monthlyProjection,
      entityDailyShare,
      operatorDailyNet,
      evSharePct,
      podSharePct,
      densityStatus,
      overlapWarning,
    };
  }, [
    pickedPolygon,
    pickedCenter,
    totalBays,
    bayMix.ev,
    bayMix.pod,
    tariffPeakAed,
    tariffOffPeakAed,
    activeSharePct,
    state.zones,
    state.configs,
    state.activeConfigId,
  ]);

  if (!open) return null;

  const applyParsedSiteMapping = (data: any, fallbackFilename: string) => {
    if (!data?.ok || !Array.isArray(data.polygon) || data.polygon.length < 3) {
      throw new Error(data?.error || 'Could not extract a valid parking boundary polygon.');
    }

    const slots: ImportedSiteSlot[] = Array.isArray(data.slots) ? data.slots : [];
    const mix = data.bayMix || {
      standard: Math.max(2, slots.length),
      ev: 0,
      pod: 0,
      premium: 0,
      loading: 0,
    };

    // Switch to custom parcel BEFORE setting polygon so Auto Parcel effect does not overwrite imported footprint
    setMapVisible(true);
    setParcelMode('custom');
    setPickedCenter(data.center);
    setPickedPolygon(data.polygon);
    setImportedSlots(slots);
    setBayMix({
      standard: Number(mix.standard ?? 0),
      ev: Number(mix.ev ?? 0),
      pod: Number(mix.pod ?? 0),
      premium: Number(mix.premium ?? 0),
      loading: Number(mix.loading ?? 0),
    });

    const baseTitle = String(
      data.suggestedZoneName ||
        data.suggestedName ||
        fallbackFilename.replace(/\.(gpkg|geojson|json)$/i, '')
    )
      .replace(/[_-]+/g, ' ')
      .trim();

    setCustomTextDirty(true);
    if (data.suggestedZoneName || baseTitle) {
      setName(data.suggestedZoneName || baseTitle);
    }
    if (data.suggestedAreaName || baseTitle) {
      setAreaName(data.suggestedAreaName || `${baseTitle} Parking Area`);
    }
    if (data.suggestedDistrict || baseTitle) {
      setAreaDistrict(data.suggestedDistrict || `${baseTitle} Site Survey`);
    }
    if (data.suggestedAddress || baseTitle) {
      setAddress(data.suggestedAddress || `${baseTitle}, Abu Dhabi (Site Mapping Import)`);
    }

    if (data.suggestedCategory) {
      setCategory(data.suggestedCategory);
    } else if (mix.ev > 0 || mix.pod > 0) {
      setCategory('EV & POD');
    } else if (mix.premium >= 3) {
      setCategory('Premium');
    }

    const parsedLayers: GpkgMapLayer[] = Array.isArray(data.layers) ? data.layers : [];
    setGpkgLayers(parsedLayers);
    setExtractedViolations(Array.isArray(data.extractedViolations) ? data.extractedViolations : []);
    setHiddenLayerNames([]);
    setFocusLayerRequest(null);

    // Auto-extract any parking rules (tariff, grace period, max duration) embedded in GPKG layer attributes
    for (const layer of parsedLayers) {
      for (const feat of layer.features || []) {
        const props = ((feat as any).properties || (feat as any).attrs || {}) as Record<string, unknown>;
        for (const [k, rawVal] of Object.entries(props)) {
          const key = k.toLowerCase();
          const num = Number(rawVal);
          if (!Number.isFinite(num) || num <= 0) continue;
          if ((key.includes('peak') || key === 'tariff' || key === 'rate' || key === 'fee') && num <= 100) {
            setTariffPeakAed(num);
          } else if (key.includes('off_peak') || key.includes('offpeak')) {
            setTariffOffPeakAed(num);
          } else if (key.includes('grace') && num <= 60) {
            setGracePeriodMinutes(Math.round(num));
          } else if ((key.includes('max_dur') || key.includes('max_hour') || key.includes('duration_limit')) && num <= 24) {
            setMaxDurationHours(Math.round(num));
          }
        }
      }
    }

    setGpkgSummary({
      filename: data.filename || fallbackFilename,
      detectedCrs: data.detectedCrs || 'EPSG:4326',
      layersCount: parsedLayers.length || 1,
      slotCount:
        slots.length > 0
          ? slots.length
          : Number(mix.standard ?? 0) +
            Number(mix.ev ?? 0) +
            Number(mix.pod ?? 0) +
            Number(mix.premium ?? 0) +
            Number(mix.loading ?? 0),
      footprintAreaSqm: Number(
        data.footprintSqm || data.footprintAreaSqm || computePolygonAreaSqm(data.polygon)
      ),
      bayMix: {
        standard: Number(mix.standard ?? 0),
        ev: Number(mix.ev ?? 0),
        pod: Number(mix.pod ?? 0),
        premium: Number(mix.premium ?? 0),
        loading: Number(mix.loading ?? 0),
      },
      slotAnalysis: data.slotAnalysis,
    });
    setGpkgError(null);
  };

  const handleSiteMappingFile = async (file: File) => {
    setGpkgLoading(true);
    setGpkgError(null);
    try {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.gpkg') && !lower.endsWith('.geojson') && !lower.endsWith('.json')) {
        throw new Error('Please upload a .gpkg (OGC GeoPackage) or .geojson site-mapping file.');
      }

      let res: Response;
      if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
        const text = await file.text();
        res = await authFetch('/api/hub/parse-gpkg', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, geojson: JSON.parse(text) }),
        });
      } else {
        const buf = await file.arrayBuffer();
        res = await authFetch(`/api/hub/parse-gpkg?filename=${encodeURIComponent(file.name)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-filename': file.name,
          },
          body: buf,
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to parse ${file.name} (HTTP ${res.status})`);
      }
      applyParsedSiteMapping(data, file.name);
    } catch (err) {
      setGpkgError(err instanceof Error ? err.message : 'Failed to parse GeoPackage file.');
    } finally {
      setGpkgLoading(false);
    }
  };

  const handleLoadSampleGpkg = async () => {
    setGpkgLoading(true);
    setGpkgError(null);
    try {
      const sampleRes = await fetch('/api/hub/sample-gpkg');
      if (!sampleRes.ok) throw new Error('Failed to fetch sample GeoPackage');
      const buf = await sampleRes.arrayBuffer();
      const parseRes = await fetch(
        '/api/hub/parse-gpkg?filename=saadiyat_site_mapping_sample.gpkg',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-filename': 'saadiyat_site_mapping_sample.gpkg',
          },
          body: buf,
        }
      );
      const data = await parseRes.json();
      if (!parseRes.ok) throw new Error(data.error || 'Failed to parse sample GeoPackage');
      applyParsedSiteMapping(data, 'saadiyat_site_mapping_sample.gpkg');
    } catch (err) {
      setGpkgError(err instanceof Error ? err.message : 'Failed to load sample GeoPackage.');
    } finally {
      setGpkgLoading(false);
    }
  };

  const clearImportedSiteMapping = () => {
    setImportedSlots([]);
    setGpkgLayers([]);
    setExtractedViolations([]);
    setHiddenLayerNames([]);
    setFocusLayerRequest(null);
    setGpkgSummary(null);
    setGpkgError(null);
    setPickedCenter(null);
    setPickedPolygon([]);
  };

  const toggleGpkgLayer = (tableName: string) => {
    setHiddenLayerNames((prev) =>
      prev.includes(tableName) ? prev.filter((name) => name !== tableName) : [...prev, tableName]
    );
  };

  const adjustBay = (key: keyof typeof bayMix, delta: number) => {
    if (importedSlots.length > 0) {
      setImportedSlots([]);
    }
    const cap = 500;
    setBayMix((prev) => {
      const nextVal = Math.max(0, Math.min(500, prev[key] + delta));
      const candidate = { ...prev, [key]: nextVal };
      const sum =
        candidate.standard +
        candidate.ev +
        candidate.pod +
        candidate.premium +
        candidate.loading;
      if (sum < 2 || sum > cap) return prev;
      return candidate;
    });
  };

  const fitBaysToDrawnParcel = () => {
    setImportedSlots([]);
    const target = analysis.recommendedBays;
    const ev = Math.max(1, Math.round(target * 0.2));
    const pod = Math.max(1, Math.round(target * 0.1));
    const premium = target >= 8 ? Math.round(target * 0.12) : 0;
    const loading = target >= 14 ? 1 : 0;
    const standard = Math.max(1, target - ev - pod - premium - loading);
    setBayMix({ standard, ev, pod, premium, loading });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!pickedCenter && pickedPolygon.length < 3) {
      setSubmitError(
        isAr
          ? 'يرجى فتح الخريطة وتحديد موقع منطقة المواقف أو استيراد ملف .gpkg أولاً.'
          : 'Please open the map and select a parking location or import a .gpkg / .geojson file first.'
      );
      return;
    }
    if (areaMode === 'new_area' && !areaName.trim()) {
      setSubmitError('Please enter a Parking Area name.');
      return;
    }
    if (!name.trim()) {
      setSubmitError('Please enter a Parking Zone name.');
      return;
    }
    if (createNewEntity && !newEntName.trim()) {
      setSubmitError('Please enter the new entity name or choose an existing entity.');
      return;
    }
    if (totalBays < 2) {
      setSubmitError('A parking zone must contain at least 2 bays.');
      return;
    }

    const finalPolygon =
      pickedPolygon.length >= 3
        ? pickedPolygon
        : pickedCenter
          ? buildAutoFootprint(pickedCenter, totalBays, parcelAngle)
          : [];
    const finalCenter = pickedCenter || {
      lat: finalPolygon[0].lat,
      lng: finalPolygon[0].lng,
    };

    setSubmitting(true);
    try {
      const res = await onCreateZone({
        name: name.trim(),
        code: code.trim() || defaultCode,
        areaId: areaMode === 'existing_area' ? targetAreaId : undefined,
        newArea:
          areaMode === 'new_area'
            ? {
                name: areaName.trim(),
                code: areaCode.trim() || undefined,
                district: areaDistrict.trim() || undefined,
              }
            : undefined,
        category,
        address: address.trim() || `${name.trim()}, Abu Dhabi`,
        lat: finalCenter.lat,
        lng: finalCenter.lng,
        polygon: finalPolygon,
        footprintAreaSqm: analysis.footprintSqm,
        tariffPeakAed,
        tariffOffPeakAed,
        maxDurationHours,
        gracePeriodMinutes,
        parkingMode,
        operatingHoursPerDay,
        requiredScansPerDay:
          parkingMode === 'closed'
            ? operatingHoursPerDay * 4
            : Math.max(1, totalBays) * operatingHoursPerDay * 4,
        allowedPermitTypes,
        entityId: createNewEntity ? undefined : selectedEntityId,
        newEntity: createNewEntity
          ? {
              name: newEntName.trim(),
              code: newEntCode.trim() || undefined,
              type: newEntType,
              revenueSharePct: newEntSharePct,
              contactEmail: newEntEmail.trim() || undefined,
              colorHex: newEntColor,
            }
          : undefined,
        bayMix,
        importedSlots: importedSlots.length > 0 ? importedSlots : undefined,
        gpkgLayers: gpkgLayers.length > 0 ? gpkgLayers : undefined,
        extractedViolations: extractedViolations.length > 0 ? extractedViolations : undefined,
        actor: operatorName,
      });

      if (!res.ok) {
        setSubmitError(res.error || 'Failed to create parking area');
      } else {
        if (res.zoneId && onCreatedSelectZone) {
          onCreatedSelectZone(res.zoneId, res.areaId);
        }
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-2 sm:p-3 overflow-y-auto lg:overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Create Parking Area & Assign Entity"
    >
      <div className="w-full max-w-7xl bg-white dark:bg-[#0F172A] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto max-h-[92vh] lg:h-[90vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0054A6] text-white flex items-center justify-center shrink-0">
              <MapPin className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {pickLang(lang, {
                  en: 'New Parking Area & Boundary Studio',
                  ar: 'استوديو إنشاء منطقة مواقف وتخطيط الحدود',
                  ur: 'نیا پارکنگ ایریا اور باؤنڈری اسٹوڈیو',
                  ru: 'Создание парковочной зоны и границ',
                })}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {pickLang(lang, {
                  en: 'Choose Auto Parcel or Draw Boundary on the map, assign Entity split, and preview bays inside your lot',
                  ar: 'اختر المخطط التلقائي أو ارسم الحدود على الخريطة، عيّن الجهة، وعاين توزيع المواقف داخل المساحة',
                  ur: 'نقشے پر آٹو پارسل یا باؤنڈری منتخب کریں، ادارہ تفویض کریں اور بے کی ترتیب دیکھیں',
                  ru: 'Выберите авто-участок или нарисуйте границы на карте, назначьте организацию и схему мест',
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-Column Body */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden p-3 sm:p-4 flex flex-col">
          <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-4 flex-1 min-h-0">
            {/* LEFT COLUMN: .gpkg Site-Mapping Uploader + Interactive Map + Pre-Creation Analysis */}
            <div className="lg:col-span-7 flex flex-col min-h-0 lg:overflow-y-auto pe-0.5 space-y-2.5">
              {/* Site-Mapping GeoPackage (.gpkg / .geojson) Uploader */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleSiteMappingFile(file);
                }}
                className={`rounded-2xl border-2 border-dashed p-2.5 transition-all shrink-0 ${
                  isDragOver
                    ? 'border-[#0054A6] bg-[#0054A6]/10 dark:bg-sky-500/15'
                    : gpkgSummary
                      ? 'border-emerald-500/45 bg-emerald-500/5 dark:bg-emerald-500/10'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/70'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".gpkg,.geojson,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSiteMappingFile(f);
                    e.currentTarget.value = '';
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        gpkgSummary
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-400'
                      }`}
                    >
                      {gpkgSummary ? (
                        <FileCheck2 className="w-4.5 h-4.5" />
                      ) : (
                        <Upload className="w-4.5 h-4.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {gpkgSummary
                          ? gpkgSummary.filename
                          : pickLang(lang, {
                              en: 'Import Site-Mapping GeoPackage (.gpkg / .geojson)',
                              ar: 'استيراد ملف المسح الجغرافي للموقع (.gpkg / .geojson)',
                              ur: 'سائٹ میپنگ جیو پیکج اپ لوڈ کریں (.gpkg)',
                              ru: 'Импорт съёмки участка (.gpkg / .geojson)',
                            })}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {gpkgSummary ? (
                          <span className="font-mono text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
                            {gpkgSummary.detectedCrs} → WGS84 · {gpkgSummary.layersCount}{' '}
                            {isAr ? 'طبقات' : 'layers'} · {gpkgSummary.slotCount}{' '}
                            {isAr ? 'مواقف مرصودة' : 'mapped bays'} ·{' '}
                            {gpkgSummary.footprintAreaSqm.toLocaleString()} m²
                          </span>
                        ) : (
                          pickLang(lang, {
                            en: 'Drag & drop a LiDAR/GIS .gpkg file to auto-map boundary & bays onto the map',
                            ar: 'اسحب وأفلت ملف .gpkg الناتج عن مسح الموقع لرسم الحدود وتوزيع المواقف تلقائياً',
                            ur: 'حدود اور پارکنگ بے نقشے پر خودکار بنانے کے لیے .gpkg فائل ڈراپ کریں',
                            ru: 'Перетащите файл .gpkg для автоматического нанесения границ и мест на карту',
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={gpkgLoading}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-bold shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {gpkgLoading
                          ? isAr
                            ? 'جاري المعالجة...'
                            : 'Parsing...'
                          : isAr
                            ? 'رفع .gpkg'
                            : 'Browse .gpkg'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={gpkgLoading}
                      onClick={() => void handleLoadSampleGpkg()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#0054A6] cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                      <span>{isAr ? 'تجربة ملف .gpkg' : 'Test Sample .gpkg'}</span>
                    </button>

                    <a
                      href="/api/hub/sample-gpkg"
                      download="saadiyat_site_mapping_sample.gpkg"
                      title={isAr ? 'تنزيل نموذج .gpkg' : 'Download Sample .gpkg'}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#0054A6] dark:hover:text-sky-400"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>

                    {gpkgSummary && (
                      <button
                        type="button"
                        onClick={clearImportedSiteMapping}
                        title={isAr ? 'مسح الاستيراد' : 'Clear imported layer'}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isAr ? 'مسح' : 'Clear'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {gpkgError && (
                  <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    {gpkgError}
                  </div>
                )}

                {gpkgSummary?.slotAnalysis && (
                  <div className="mt-2.5 px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-emerald-500/25 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                        {isAr ? 'تحليل استخراج المواقف والمناطق' : 'Slot & Feature Derivation'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono font-bold tabular-nums">
                        {gpkgSummary.bayMix.standard > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                            STD {gpkgSummary.bayMix.standard}
                          </span>
                        )}
                        {gpkgSummary.bayMix.ev > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                            EV {gpkgSummary.bayMix.ev}
                          </span>
                        )}
                        {gpkgSummary.bayMix.pod > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/12 text-sky-700 dark:text-sky-300">
                            POD {gpkgSummary.bayMix.pod}
                          </span>
                        )}
                        {gpkgSummary.bayMix.premium > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300">
                            PREM {gpkgSummary.bayMix.premium}
                          </span>
                        )}
                        {gpkgSummary.bayMix.loading > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-orange-500/12 text-orange-700 dark:text-orange-300">
                            LOAD {gpkgSummary.bayMix.loading}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {gpkgSummary.slotAnalysis.explanation}
                    </div>
                    {gpkgSummary.slotAnalysis.otherAreaLayers.length > 0 && (
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {isAr ? 'مناطق وطبقات أخرى محفوظة للعرض:' : 'Other mapped layers preserved:'}
                        </span>{' '}
                        {gpkgSummary.slotAnalysis.otherAreaLayers
                          .map((l) => `${l.tableName} (${l.featureCount}× ${l.geometryType})`)
                          .join(', ')}
                      </div>
                    )}
                  </div>
                )}

                {/* GeoPackage Multi-Layer Inspector & Show/Hide Visibility Toggles */}
                {gpkgLayers.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                        <Layers className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                        <span>
                          {isAr
                            ? `طبقات الملف الجغرافي (${gpkgLayers.length - hiddenLayerNames.length}/${gpkgLayers.length} ظاهرة)`
                            : `GeoPackage Layers (${gpkgLayers.length - hiddenLayerNames.length}/${gpkgLayers.length} visible)`}
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHiddenLayerNames([])}
                          className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#0054A6] cursor-pointer"
                        >
                          {isAr ? 'إظهار الكل' : 'Show All'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHiddenLayerNames(gpkgLayers.map((l) => l.tableName))}
                          className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold text-slate-600 dark:text-slate-300 hover:border-rose-500 cursor-pointer"
                        >
                          {isAr ? 'إخفاء الكل' : 'Hide All'}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pe-0.5">
                      {gpkgLayers.map((layer) => {
                        const isVisible = !hiddenLayerNames.includes(layer.tableName);
                        const roleLabel =
                          layer.role === 'boundary'
                            ? isAr
                              ? 'حدود'
                              : 'Boundary'
                            : layer.role === 'slots'
                              ? isAr
                                ? 'مواقف'
                                : 'Bays'
                              : layer.role === 'aisles'
                                ? isAr
                                  ? 'مسارات'
                                  : 'Aisles'
                                : layer.role === 'cameras'
                                  ? isAr
                                    ? 'حساسات'
                                    : 'Sensors'
                                  : isAr
                                    ? 'طبقة'
                                    : 'Vector';
                        const sampleAttrs = layer.features[0]?.props
                          ? Object.entries(layer.features[0].props)
                              .slice(0, 2)
                              .map(([k, v]) => `${k}: ${String(v)}`)
                              .join(' · ')
                          : layer.columns.slice(0, 3).join(', ');

                        return (
                          <div
                            key={layer.tableName}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border transition-all ${
                              isVisible
                                ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 shadow-2xs'
                                : 'bg-slate-100/70 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 opacity-60'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border"
                                style={{
                                  backgroundColor: `${layer.colorHex}18`,
                                  borderColor: `${layer.colorHex}55`,
                                  color: layer.colorHex,
                                }}
                                title={`${layer.geometryType} · ${layer.crsLabel}`}
                              >
                                {layer.role === 'cameras' ? (
                                  <Camera className="w-3.5 h-3.5" />
                                ) : layer.role === 'aisles' ||
                                  layer.geometryType.includes('LINE') ? (
                                  <Spline className="w-3.5 h-3.5" />
                                ) : layer.geometryType.includes('POLYGON') ||
                                  layer.role === 'boundary' ? (
                                  <Pentagon className="w-3.5 h-3.5" />
                                ) : (
                                  <span
                                    className="w-2.5 h-2.5 rounded-full"
                                    style={{ backgroundColor: layer.colorHex }}
                                  />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-mono text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                                    {layer.tableName}
                                  </span>
                                  <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[9.5px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                                    {roleLabel}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                                  {layer.featureCount}× {layer.geometryType} · {layer.crsLabel}
                                  {sampleAttrs ? ` · ${sampleAttrs}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {layer.features.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!isVisible) toggleGpkgLayer(layer.tableName);
                                    setFocusLayerRequest({
                                      tableName: layer.tableName,
                                      nonce: Date.now(),
                                    });
                                  }}
                                  title={isAr ? 'تقريب على الطبقة' : 'Zoom to layer features'}
                                  className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#0054A6]/12 text-slate-600 dark:text-slate-300 hover:text-[#0054A6] flex items-center justify-center cursor-pointer"
                                >
                                  <Crosshair className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleGpkgLayer(layer.tableName)}
                                title={
                                  isVisible
                                    ? isAr
                                      ? 'إخفاء الطبقة'
                                      : 'Hide layer on map'
                                    : isAr
                                      ? 'إظهار الطبقة'
                                      : 'Show layer on map'
                                }
                                className={`w-6 h-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                                  isVisible
                                    ? 'bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-400 hover:bg-[#0054A6]/20'
                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {isVisible ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {!mapVisible ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/85 dark:bg-slate-900/70 p-6 flex flex-col items-center justify-center text-center min-h-[260px] space-y-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#0054A6]/10 dark:bg-sky-500/15 border border-[#0054A6]/20 flex items-center justify-center text-[#0054A6] dark:text-sky-400">
                    <MapPin className="w-5.5 h-5.5" />
                  </div>
                  <div className="space-y-1 max-w-md">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {pickLang(lang, {
                        en: 'No Parking Location or Map Loaded Yet',
                        ar: 'لم يتم فتح الخريطة أو تحديد موقع للمواقف بعد',
                        ur: 'ابھی کوئی نقشہ یا پارکنگ مقام منتخب نہیں کیا گیا',
                        ru: 'Карта и расположение парковки ещё не выбраны',
                      })}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {pickLang(lang, {
                        en: 'Upload a .gpkg / .geojson survey file above, or open the interactive map to place a location and draw boundaries.',
                        ar: 'قم باستيراد ملف .gpkg أعلاه، أو افتح الخريطة التفاعلية لاختيار موقع المواقف ورسم الحدود.',
                        ur: 'اوپر .gpkg فائل اپ لوڈ کریں، یا مقام منتخب کرنے کے لیے انٹرایکٹو نقشہ کھولیں۔',
                        ru: 'Загрузите файл .gpkg выше или откройте интерактивную карту для выбора участка.',
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMapVisible(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold shadow-sm cursor-pointer transition-colors"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>
                      {pickLang(lang, {
                        en: 'Open Interactive Map',
                        ar: 'فتح الخريطة التفاعلية',
                        ur: 'انٹرایکٹو نقشہ کھولیں',
                        ru: 'Открыть интерактивную карту',
                      })}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                      {pickedCenter
                        ? `${pickedCenter.lat.toFixed(5)}, ${pickedCenter.lng.toFixed(5)}`
                        : isAr
                          ? 'لم يتم وضع الدبوس بعد — انقر على الخريطة أو اختر قطاعاً'
                          : 'No pin placed yet — click map or choose a sector'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(pickedCenter || pickedPolygon.length > 0) && (
                        <button
                          type="button"
                          onClick={clearImportedSiteMapping}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10.5px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{isAr ? 'مسح الموقع' : 'Clear Location'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setMapVisible(false)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10.5px] font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <EyeOff className="w-3 h-3" />
                        <span>{isAr ? 'إخفاء الخريطة' : 'Hide Map'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Compact Slot-Draw Options Strip — Only Shown When Active (Saves Full Row Height) */}
                  {(slotDrawEnabled || importedSlots.length > 0) && (
                    <div className="rounded-xl border border-sky-200/80 dark:border-sky-800 bg-sky-50/75 dark:bg-sky-950/35 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {slotDrawEnabled && (
                          <>
                            {([
                              ['vertical', isAr ? 'عمودي' : 'Vertical'],
                              ['parallel', isAr ? 'موازي' : 'Parallel'],
                              ['side', isAr ? 'مائل 45°' : 'Side 45°'],
                            ] as const).map(([key, label]) => (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setSlotOrientation(key)}
                                className={`h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                                  slotOrientation === key
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                            <select
                              value={slotDrawType}
                              onChange={(e) => setSlotDrawType(e.target.value as any)}
                              className="h-7 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold cursor-pointer"
                            >
                              <option value="Standard">{isAr ? 'عادي' : 'Standard'}</option>
                              <option value="EV">EV</option>
                              <option value="POD">POD</option>
                              <option value="Premium">{isAr ? 'مميز' : 'Premium'}</option>
                              <option value="Restricted">{isAr ? 'ممنوع' : 'Restricted'}</option>
                            </select>
                            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                              <button
                                type="button"
                                onClick={() => setSlotDrawAngle((a) => (a - 15 + 360) % 360)}
                                className="h-7 px-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold cursor-pointer"
                                title="Rotate -15°"
                              >
                                -15°
                              </button>
                              <span className="px-1.5 font-mono text-[10.5px] font-bold text-slate-500">
                                {slotDrawAngle}°
                              </span>
                              <button
                                type="button"
                                onClick={() => setSlotDrawAngle((a) => (a + 15) % 360)}
                                className="h-7 px-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold cursor-pointer"
                                title="Rotate +15°"
                              >
                                +15°
                              </button>
                            </div>
                          </>
                        )}
                      </div>

                      {importedSlots.length > 0 && (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[10.5px] font-extrabold text-[#0054A6]">
                            {importedSlots.length} {isAr ? 'موقف' : 'slots'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setImportedSlots((prev) => prev.slice(0, -1))}
                            className="h-6 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold cursor-pointer"
                          >
                            {isAr ? 'تراجع' : 'Undo'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportedSlots([])}
                            className="h-6 px-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 border border-rose-200 dark:border-rose-800 text-[10.5px] font-bold cursor-pointer"
                          >
                            {isAr ? 'مسح' : 'Clear'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <ZoneMapPicker
                    zones={state.zones}
                    entities={entities}
                    pickedCenter={pickedCenter}
                    pickedPolygon={pickedPolygon}
                    parcelMode={parcelMode}
                    parcelAngle={parcelAngle}
                    slotDrawEnabled={slotDrawEnabled}
                    onToggleSlotDraw={() => setSlotDrawEnabled((v) => !v)}
                    onDrawSlotClick={handleDrawSlotClick}
                    onChangeParcelMode={(nextMode) => {
                      setParcelMode(nextMode);
                      if (nextMode === 'auto' && importedSlots.length > 0) {
                        setImportedSlots([]);
                      }
                    }}
                    onRotateParcel={() => {
                      setImportedSlots([]);
                      setParcelMode('auto');
                      setParcelAngle((a) => (a + 15) % 90);
                    }}
                    onChangeCenter={(coords, preset) => {
                      setPickedCenter(coords);
                      if (preset) {
                        setImportedSlots([]);
                        setGpkgLayers([]);
                        setHiddenLayerNames([]);
                        setFocusLayerRequest(null);
                        setGpkgSummary(null);
                        setAddress(preset.address);
                        if (!customTextDirty) {
                          setAreaName(preset.areaName);
                          setAreaCode(`${preset.areaCode}-${parkingAreas.length + 1}`);
                          setAreaDistrict(preset.district);
                          setName(preset.zoneName);
                          setCategory(preset.suggestedCategory);
                        }
                      }
                    }}
                    onChangePolygon={setPickedPolygon}
                    plannedBayCount={totalBays}
                    bayMix={bayMix}
                    importedSlots={importedSlots}
                    gpkgLayers={gpkgLayers}
                    hiddenLayerNames={hiddenLayerNames}
                    focusLayerRequest={focusLayerRequest}
                    entityColorHex={activeEntityColor}
                    lang={lang}
                  />
                </div>
              )}

              {/* Live Pre-Launch Spatial & Financial Feasibility Analysis */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                    <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {pickLang(lang, {
                        en: 'Area & Revenue Feasibility Preview',
                        ar: 'معاينة الجدوى المكانية والعائد المتوقع',
                        ur: 'ایریا اور آمدنی کا فزیبلٹی جائزہ',
                        ru: 'Экономика участка и вместимость',
                      })}
                    </span>
                  </div>
                  {!analysis.hasLocationGeometry ? (
                    <span className="px-2.5 py-0.5 rounded-lg text-[10.5px] font-bold border bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300/70 dark:border-slate-700 tabular-nums">
                      {isAr ? 'لم يتم تحديد الموقع' : 'Location Not Set'}
                    </span>
                  ) : (
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-bold border tabular-nums ${
                        analysis.densityStatus === 'optimal'
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : analysis.densityStatus === 'tight'
                            ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30'
                            : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {analysis.sqmPerBay} m² / bay ·{' '}
                      {analysis.densityStatus === 'optimal'
                        ? isAr
                          ? 'كثافة مثالية'
                          : 'Optimal Layout'
                        : analysis.densityStatus === 'tight'
                          ? isAr
                            ? 'مضغوط'
                            : 'Compact Fit'
                          : isAr
                            ? 'مساحة صغيرة'
                            : 'Expand Parcel'}
                    </span>
                  )}
                </div>

                {/* 4 Quantitative Analysis Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                      <Ruler className="w-3 h-3 text-sky-600" />
                      <span>{isAr ? 'مساحة الأرض' : 'Parcel Footprint'}</span>
                    </div>
                    <div className="mt-1 font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {analysis.hasLocationGeometry
                        ? `${analysis.footprintSqm.toLocaleString()} m²`
                        : '—'}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                      {totalBays} bays ({analysis.evSharePct}% EV)
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                      <Coins className="w-3 h-3 text-emerald-600" />
                      <span>{isAr ? 'الإيراد اليومي (65%)' : 'Target Daily (65%)'}</span>
                    </div>
                    <div className="mt-1 font-mono text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      AED {analysis.targetDailyRev.toLocaleString()}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                      Peak: AED {analysis.peakDailyRev.toLocaleString()}/d
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                      <Building2 className="w-3 h-3 text-[#0054A6]" />
                      <span>
                        {isAr ? `حصة الجهة (${activeSharePct}%)` : `Entity Split (${activeSharePct}%)`}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-sm font-extrabold text-[#0054A6] dark:text-sky-400 tabular-nums">
                      AED {analysis.entityDailyShare.toLocaleString()}/d
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                      SAAED: AED {analysis.operatorDailyNet.toLocaleString()}/d
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {isAr ? 'التوقّع الشهري' : '30-Day Run Rate'}
                    </div>
                    <div className="mt-1 font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                      AED {Math.round(analysis.monthlyProjection / 1000).toLocaleString()}k
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                      {!pickedCenter ? (
                        <span className="text-slate-400">
                          {isAr ? 'بانتظار تحديد الموقع' : 'Location pending'}
                        </span>
                      ) : analysis.overlapWarning ? (
                        <span className="text-amber-600 font-bold">
                          Near {analysis.nearestCode} ({analysis.nearestDistM}m)
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          +{(analysis.nearestDistM / 1000).toFixed(1)}km expansion
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Entity Split Visual Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10.5px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      {isAr ? 'حصة الجهة المالكة' : 'Entity Revenue Share'} ({activeSharePct}%)
                    </span>
                    <span>
                      {isAr ? 'حصة التشغيل (SAAED)' : 'Operator Share'} ({100 - activeSharePct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${activeSharePct}%`,
                        backgroundColor: activeEntityColor,
                      }}
                    />
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${100 - activeSharePct}%` }}
                    />
                  </div>
                </div>

                {analysis.overlapWarning && (
                  <div className="flex items-center gap-2 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {pickLang(lang, {
                        en: `Selected parcel is ${analysis.nearestDistM}m from ${analysis.nearestCode}. Verify demand separation or pick another sector.`,
                        ar: `الموقع المختار يبعد ${analysis.nearestDistM} متر فقط عن ${analysis.nearestCode}. تأكد من عدم تداخل الطلب.`,
                        ur: `منتخب مقام ${analysis.nearestCode} سے صرف ${analysis.nearestDistM} میٹر دور ہے۔`,
                        ru: `Выбранный участок в ${analysis.nearestDistM} м от ${analysis.nearestCode}.`,
                      })}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Smart 3-Step No-Scroll Studio Panel + Pinned Action Bar */}
            <div className="lg:col-span-5 flex flex-col min-h-0 h-full">
              {/* Smart 3-Step Pill Switcher */}
              <div className="grid grid-cols-3 gap-1.5 p-1 mb-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 shrink-0">
                {(
                  [
                    [1, isAr ? '1. المنطقة والجهة' : '1. Area & Entity'],
                    [2, isAr ? '2. التعرفة والتصاريح' : '2. Tariffs & Permits'],
                    [3, isAr ? '3. المواقف والمسح' : '3. Bays & 15m Plan'],
                  ] as const
                ).map(([stepNum, label]) => {
                  const active = formStep === stepNum;
                  return (
                    <button
                      key={stepNum}
                      type="button"
                      onClick={() => setFormStep(stepNum)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer truncate ${
                        active
                          ? 'bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/60'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Scroll-free Active Step Body */}
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pe-0.5">
              {/* Step 0: Parent Parking Area Mode (New Area vs Zone inside existing Area) */}
              <div className={formStep === 1 ? 'rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-white dark:bg-slate-900' : 'hidden'}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                    <span>
                      {pickLang(lang, {
                        en: '0. Parking Area Hierarchy',
                        ar: '0. تسلسل منطقة المواقف',
                        ur: '0. پارکنگ ایریا درجہ بندی',
                        ru: '0. Парковочная зона / район',
                      })}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setAreaMode('new_area')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      areaMode === 'new_area'
                        ? 'bg-[#0054A6] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {isAr ? '+ إنشاء منطقة جديدة' : '+ New Parking Area'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAreaMode('existing_area')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      areaMode === 'existing_area'
                        ? 'bg-[#0054A6] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {isAr ? 'إضافة نطاق لمنطقة حالية' : 'Add Zone to Existing Area'}
                  </button>
                </div>

                {areaMode === 'new_area' ? (
                  <div className="space-y-2 pt-0.5">
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder={isAr ? 'اسم المنطقة الرئيسية...' : 'Parking Area Name'}
                        value={areaName}
                        onChange={(e) => {
                          setCustomTextDirty(true);
                          setAreaName(e.target.value);
                        }}
                        className="col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="AREA-CODE"
                        value={areaCode}
                        onChange={(e) => {
                          setCustomTextDirty(true);
                          setAreaCode(e.target.value.toUpperCase());
                        }}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs font-mono font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder={isAr ? 'الحي / القطاع...' : 'District / Sector'}
                      value={areaDistrict}
                      onChange={(e) => {
                        setCustomTextDirty(true);
                        setAreaDistrict(e.target.value);
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                ) : (
                  <select
                    value={targetAreaId}
                    onChange={(e) => setTargetAreaId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    {parkingAreas.map((pa) => (
                      <option key={pa.id} value={pa.id}>
                        {pa.code} — {pa.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Step 1: Entity Assignment */}
              <div className={formStep === 1 ? 'rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-white dark:bg-slate-900' : 'hidden'}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                    <span>
                      {pickLang(lang, {
                        en: '1. Assign Parking Entity',
                        ar: '1. تعيين الجهة المالكة / المشغّلة',
                        ur: '1. پارکنگ ادارہ تفویض کریں',
                        ru: '1. Назначить организацию',
                      })}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreateNewEntity((v) => !v)}
                    className="text-[11px] font-bold text-[#0054A6] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {createNewEntity
                      ? pickLang(lang, {
                          en: 'Choose Existing Entity',
                          ar: 'اختيار جهة حالية',
                          ur: 'موجودہ ادارہ منتخب کریں',
                          ru: 'Выбрать из списка',
                        })
                      : pickLang(lang, {
                          en: '+ New Entity',
                          ar: '+ إضافة جهة جديدة',
                          ur: '+ نیا ادارہ بنائیں',
                          ru: '+ Новая организация',
                        })}
                  </button>
                </div>

                {!createNewEntity ? (
                  <div className="space-y-2">
                    <select
                      value={selectedEntityId}
                      onChange={(e) => setSelectedEntityId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      {entities.map((ent) => (
                        <option key={ent.id} value={ent.id}>
                          {ent.name} ({ent.type} · {ent.revenueSharePct}% share)
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                      <span>
                        {entities.find((e) => e.id === selectedEntityId)?.type || 'Authority'}
                      </span>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                        {activeSharePct}% Entity Share
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder={isAr ? 'اسم الجهة...' : 'Entity Name (e.g. Yas Holding)'}
                        value={newEntName}
                        onChange={(e) => setNewEntName(e.target.value)}
                        className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Code (e.g. YAS)"
                        value={newEntCode}
                        onChange={(e) => setNewEntCode(e.target.value.toUpperCase())}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newEntType}
                        onChange={(e) => setNewEntType(e.target.value as EntityType)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      >
                        {ENTITY_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10.5px] font-semibold text-slate-500 whitespace-nowrap">
                          Share %:
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={newEntSharePct}
                          onChange={(e) => setNewEntSharePct(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <input
                        type="email"
                        placeholder="Contact email (optional)"
                        value={newEntEmail}
                        onChange={(e) => setNewEntEmail(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                      <div className="flex items-center gap-1">
                        {ENTITY_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setNewEntColor(hex)}
                            className={`w-4.5 h-4.5 rounded-full cursor-pointer border-2 ${
                              newEntColor === hex
                                ? 'border-slate-900 dark:border-white scale-110'
                                : 'border-transparent'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Zone Identity & Tariffs */}
              <div className={formStep === 2 ? 'rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-white dark:bg-slate-900' : 'hidden'}>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                  <span>
                    {pickLang(lang, {
                      en: '2. Parking Zone Inside Area & Tariff Policy',
                      ar: '2. النطاق داخل المنطقة والتعرفة',
                      ur: '2. زون کی تفصیلات اور کرایہ پالیسی',
                      ru: '2. Сектор парковки и тарифы',
                    })}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                      {isAr ? 'اسم النطاق' : 'Parking Zone Name'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={isAr ? 'أدخل اسم النطاق...' : 'Enter parking zone name'}
                      value={name}
                      onChange={(e) => {
                        setCustomTextDirty(true);
                        setName(e.target.value);
                      }}
                      className="mt-0.5 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                      {isAr ? 'رمز النطاق' : 'Zone Code'}
                    </label>
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      className="mt-0.5 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                      {isAr ? 'الفئة' : 'Category'}
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ParkingZone['category'])}
                      className="mt-0.5 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      <option value="Standard">Standard</option>
                      <option value="Premium">Premium</option>
                      <option value="Commercial">Commercial</option>
                      <option value="EV & POD">EV &amp; POD</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                      {isAr ? 'العنوان' : 'Site Address'}
                    </label>
                    <input
                      type="text"
                      placeholder={isAr ? 'أدخل عنوان الموقع...' : 'Street / sector address'}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="mt-0.5 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-0.5">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Peak (AED/h)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={tariffPeakAed}
                      onChange={(e) => setTariffPeakAed(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Off-Peak
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={tariffOffPeakAed}
                      onChange={(e) => setTariffOffPeakAed(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Max (hrs)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={maxDurationHours}
                      onChange={(e) => setMaxDurationHours(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Grace (min)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={gracePeriodMinutes}
                      onChange={(e) => setGracePeriodMinutes(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Allowed Permit Types for This Parking Area */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-extrabold text-slate-700 dark:text-slate-200">
                      {pickLang(lang, {
                        en: 'Allowed Permit Types for This Parking',
                        ar: 'أنواع التصاريح المسموحة لهذا الموقف',
                      })}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {allowedPermitTypes.length}/5
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { key: 'Resident Permit' as const, ar: 'تصريح مقيم' },
                        { key: 'All Zones Permit' as const, ar: 'جميع المناطق' },
                        { key: 'Villa Parking' as const, ar: 'موقف فيلا' },
                        { key: 'EV Pass' as const, ar: 'مركبة كهربائية' },
                        { key: 'POD Permit' as const, ar: 'أصحاب الهمم' },
                      ] as const
                    ).map((pt) => {
                      const active = allowedPermitTypes.includes(pt.key);
                      return (
                        <button
                          key={pt.key}
                          type="button"
                          onClick={() =>
                            setAllowedPermitTypes((prev) =>
                              prev.includes(pt.key)
                                ? prev.filter((item) => item !== pt.key)
                                : [...prev, pt.key]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#0054A6] border-[#0054A6] text-white shadow-2xs'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {isAr ? pt.ar : pt.key}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Step 3: Bay Capacity & Mix Builder */}
              <div className={formStep === 3 ? 'rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-white dark:bg-slate-900' : 'hidden'}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {pickLang(lang, {
                      en: '3. Bay Mix & Lot Capacity',
                      ar: '3. تصميم سعة وتوزيع المواقف',
                      ur: '3. پارکنگ بے کی تعداد اور اقسام',
                      ru: '3. Конфигурация парковочных мест',
                    })}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {parcelMode === 'custom' &&
                      analysis.hasLocationGeometry &&
                      analysis.recommendedBays !== totalBays && (
                      <button
                        type="button"
                        onClick={fitBaysToDrawnParcel}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0054A6]/10 hover:bg-[#0054A6]/20 border border-[#0054A6]/30 text-[#0054A6] dark:text-sky-300 text-[10.5px] font-bold cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>
                          {isAr
                            ? `ملاءمة (${analysis.recommendedBays})`
                            : `Fit to Parcel (${analysis.recommendedBays})`}
                        </span>
                      </button>
                    )}
                    <span className="px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-mono text-[11px] font-extrabold tabular-nums">
                      {totalBays} {isAr ? 'موقف' : 'Bays'}
                    </span>
                  </div>
                </div>

                {/* Stacked mix proportion bar matching ZoneMapPicker dot hex colors */}
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                  <div
                    className="bg-[#475569] transition-all"
                    style={{ width: `${(bayMix.standard / Math.max(1, totalBays)) * 100}%` }}
                  />
                  <div
                    className="bg-[#10B981] transition-all"
                    style={{ width: `${(bayMix.ev / Math.max(1, totalBays)) * 100}%` }}
                  />
                  <div
                    className="bg-[#6366F1] transition-all"
                    style={{ width: `${(bayMix.pod / Math.max(1, totalBays)) * 100}%` }}
                  />
                  <div
                    className="bg-[#0284C7] transition-all"
                    style={{ width: `${(bayMix.premium / Math.max(1, totalBays)) * 100}%` }}
                  />
                  <div
                    className="bg-[#F59E0B] transition-all"
                    style={{ width: `${(bayMix.loading / Math.max(1, totalBays)) * 100}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      ['standard', 'Standard', 'bg-[#475569]'],
                      ['ev', 'EV Charge', 'bg-[#10B981]'],
                      ['pod', 'POD Access', 'bg-[#6366F1]'],
                      ['premium', 'Premium', 'bg-[#0284C7]'],
                      ['loading', 'Loading', 'bg-[#F59E0B]'],
                    ] as const
                  ).map(([key, label, dotClass]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                        <span className={`w-2 h-2 rounded-full ${dotClass} shrink-0`} />
                        {label}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => adjustBay(key, -1)}
                          className="w-5 h-5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-100"
                        >
                          <Minus className="w-2.5 h-2.5" />
                        </button>
                        <span className="w-5 text-center font-mono text-[11px] font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {bayMix[key]}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustBay(key, 1)}
                          className="w-5 h-5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-100"
                        >
                          <Plus className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Pre-Approval Auto-Patrol & Survey Plan Summary */}
                <div className="mt-2 p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/50 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#0F2942] dark:text-sky-200">
                      {isAr ? 'خطة المسح والدوريات قبل الاعتماد' : 'Pre-Approval Patrol & Auto-Assign Plan'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#0054A6] text-white font-mono text-[10px] font-bold">
                      {isAr ? 'كل 15 دقيقة' : '15m Cycle'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-sky-200 text-[#0F2942] dark:text-sky-200 font-bold text-[10px]">
                      👤 {isAr ? 'مفتش (3×8س)' : 'Inspector (3×8h)'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-sky-200 text-[#0F2942] dark:text-sky-200 font-bold text-[10px]">
                      🚓 {isAr ? 'دورية ذكية' : 'ANPR Patrol'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-sky-200 text-[#0F2942] dark:text-sky-200 font-bold text-[10px]">
                      🤖 {isAr ? 'روبوت ميداني' : 'Autonomous Robot'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-300">
                    {isAr
                      ? 'بعد الحفظ يمكنك تعديل أي وردية (المفتش / الدورية / الروبوت) وتحديد الزونات من مركز التغطية → جدولة القوى العاملة.'
                      : 'After saving, customize each shift’s inspector, patrol, or robot and pick specific zones in Coverage → Workforce Scheduler.'}
                  </div>
                </div>
              </div>

              {submitError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {submitError}
                </div>
              )}

              {/* Monitoring Mode (Open Slot vs Closed Area) + Auto 15-Minute Required Scans Calculator */}
              <div className={formStep === 3 ? 'p-3 rounded-2xl bg-sky-50/85 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 space-y-2' : 'hidden'}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#0F2942] dark:text-sky-200">
                    {isAr ? 'نمط الرصد وجدول المسح المطلوب (كل 15 دقيقة)' : 'Monitoring Mode & 15-Min Required Scans'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#0054A6] text-white text-[10px] font-mono font-bold">
                    4× / hr
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setParkingMode('open')}
                    className={`py-2 px-3 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      parkingMode === 'open'
                        ? 'bg-[#0F2942] text-white border-[#0F2942]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {isAr ? 'موقف مفتوح (رصد بالسلوت)' : 'Open Lot (By Slot)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setParkingMode('closed')}
                    className={`py-2 px-3 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      parkingMode === 'closed'
                        ? 'bg-[#0F2942] text-white border-[#0F2942]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {isAr ? 'موقف مغلق (رصد بالموقف)' : 'Closed Lot (By Area)'}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <label className="font-bold text-slate-600 dark:text-slate-300">
                    {isAr ? 'ساعات التشغيل يومياً:' : 'Operating Hours / Day:'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={operatingHoursPerDay}
                    onChange={(e) => setOperatingHoursPerDay(Math.max(1, Math.min(24, Number(e.target.value) || 16)))}
                    className="w-20 h-8 px-2 rounded-lg border border-sky-300 bg-white dark:bg-slate-900 font-mono text-xs font-bold text-center"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-sky-200/70">
                    <div className="text-[10px] text-slate-500">
                      {isAr ? 'عدد دورات المسح يومياً (كل 15 د)' : 'Daily Sweeps (15m cycle)'}
                    </div>
                    <div className="text-base font-black font-mono text-[#0054A6]">
                      {operatingHoursPerDay * 4}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/70">
                    <div className="text-[10px] text-slate-500">
                      {parkingMode === 'closed'
                        ? isAr ? 'مسحات البوابة / اليوم' : 'Gate Area Scans / Day'
                        : isAr ? 'إجمالي مسحات المواقف / اليوم' : 'Total Bay Scans / Day'}
                    </div>
                    <div className="text-base font-black font-mono text-emerald-600">
                      {parkingMode === 'closed'
                        ? operatingHoursPerDay * 4
                        : Math.max(1, totalBays) * operatingHoursPerDay * 4}
                    </div>
                  </div>
                </div>
              </div>
              </div>

              {/* Pinned Bottom Action Bar (Always Visible — Zero Scrolling) */}
              <div className="shrink-0 pt-2.5 mt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-white dark:bg-[#0F172A]">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  {formStep > 1 && (
                    <button
                      type="button"
                      onClick={() => setFormStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
                      className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {isAr ? 'السابق' : 'Back'}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {formStep < 3 && (
                    <button
                      type="button"
                      onClick={() => setFormStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s))}
                      className="px-3.5 py-2 rounded-xl bg-sky-100 hover:bg-sky-200 text-[#0054A6] text-xs font-extrabold cursor-pointer"
                    >
                      {isAr ? 'التالي →' : 'Next →'}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] hover:from-[#004488] hover:to-[#0369A1] text-white text-xs font-extrabold shadow-md shadow-[#0054A6]/25 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {submitting
                        ? isAr
                          ? 'جاري الحفظ...'
                          : 'Saving...'
                        : pickLang(lang, {
                            en: `Save ${code || defaultCode}`,
                            ar: `حفظ ${code || defaultCode}`,
                            ur: `${code || defaultCode} محفوظ کریں`,
                            ru: `Сохранить ${code || defaultCode}`,
                          })}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
