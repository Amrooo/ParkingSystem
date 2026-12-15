import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  FileCode2,
  Layers,
  MapPin,
  Play,
  Plus,
  Radio,
  Satellite,
  ShieldCheck,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {
  CameraUnit,
  IncomingGisArea,
  ParkingHubState,
  ParkingSpace,
  ZoneGpkgLayer,
} from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';

interface EntityGisAreasViewProps {
  state: ParkingHubState;
  lang: Language;
  onRefreshState: () => Promise<void> | void;
  onLocateZone?: (zoneId: string) => void;
}

/* ============================================================================
 * Interactive Moscow-Pilot-Style Leaflet GIS & GPKG Map Preview Component
 * ============================================================================ */
function GisAreaLeafletPreviewMap({
  area,
  hiddenLayers,
  satellite,
}: {
  area: IncomingGisArea;
  hiddenLayers: string[];
  satellite: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, {
      center: [area.centerLat, area.centerLng],
      zoom: 18,
      zoomControl: true,
      attributionControl: false,
    });
    mapRef.current = map;
    overlayRef.current = L.layerGroup().addTo(map);

    // Ensure Leaflet recalculates size inside modal animation
    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
      tileRef.current = null;
    };
  }, [area.id]);

  // Basemap switcher (Street vs Satellite)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    const url = satellite
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
    tileRef.current = L.tileLayer(url, { maxZoom: 21 }).addTo(map);
  }, [satellite, area.id]);

  // Render Boundary, GPKG Vector Layers & Individual Slots
  useEffect(() => {
    const map = mapRef.current;
    const group = overlayRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const hiddenSet = new Set(hiddenLayers);
    const boundsPoints: L.LatLngExpression[] = [];

    // 1. Zone Boundary Polygon
    if (area.boundary && area.boundary.length >= 3 && !hiddenSet.has('zone_boundary')) {
      const latlngs = area.boundary.map((p) => [p.lat, p.lng] as [number, number]);
      latlngs.forEach((pt) => boundsPoints.push(pt));
      L.polygon(latlngs, {
        color: '#0284C7',
        weight: 2,
        dashArray: '6 4',
        fillColor: '#0EA5E9',
        fillOpacity: 0.06,
      })
        .bindTooltip(`${area.areaName} (${area.zoneCode}) · Geofence`, { sticky: true })
        .addTo(group);
    }

    // 2. Raw GPKG Layers (if parsed from a real .gpkg file like Moscow Pilot)
    if (area.gpkgLayers && area.gpkgLayers.length > 0) {
      area.gpkgLayers.forEach((layer) => {
        if (hiddenSet.has(layer.tableName)) return;
        const isRestrictedLayer = /restrict|no.?park|hydrant|crossroad|forbid|prohibit/i.test(layer.tableName);
        const strokeColor = isRestrictedLayer ? '#64748B' : layer.colorHex || '#10B981';

        layer.features.forEach((feat) => {
          if (!feat.coords || feat.coords.length === 0) return;
          const pts = feat.coords.map((c) => [c.lat, c.lng] as [number, number]);
          pts.forEach((pt) => boundsPoints.push(pt));

          if (feat.kind === 'polygon' && pts.length >= 3) {
            L.polygon(pts, {
              color: strokeColor,
              weight: 1.5,
              fillColor: strokeColor,
              fillOpacity: isRestrictedLayer ? 0.32 : 0.16,
            })
              .bindTooltip(`${layer.tableName}${feat.label ? ` · ${feat.label}` : ''}`, { sticky: true })
              .addTo(group);
          } else if (feat.kind === 'polyline' && pts.length >= 2) {
            L.polyline(pts, {
              color: strokeColor,
              weight: 2.5,
              opacity: 0.8,
            })
              .bindTooltip(layer.tableName, { sticky: true })
              .addTo(group);
          } else if (feat.kind === 'point') {
            L.circleMarker(pts[0], {
              radius: 4,
              color: strokeColor,
              fillColor: strokeColor,
              fillOpacity: 0.9,
            })
              .bindTooltip(`${layer.tableName}${feat.label ? ` · ${feat.label}` : ''}`, { sticky: true })
              .addTo(group);
          }
        });
      });
    }

    // 3. Individual Parking Slots & Restricted Bays (Always crisp & interactive)
    area.slots.forEach((slot) => {
      const isRestricted = slot.type === 'Restricted';
      if (isRestricted && hiddenSet.has('__restricted__')) return;
      if (!isRestricted && hiddenSet.has('__slots__')) return;

      const color =
        slot.type === 'Restricted'
          ? '#64748B'
          : slot.type === 'POD'
            ? '#6366F1'
            : slot.type === 'EV'
              ? '#0EA5E9'
              : slot.type === 'Premium'
                ? '#F59E0B'
                : '#10B981';

      const tooltipHtml = `<div style="font-family:ui-monospace,monospace;font-size:11px;font-weight:700">${slot.code} · ${slot.type}${
        slot.rulesNote ? `<div style="font-weight:500;color:#64748b">${slot.rulesNote}</div>` : ''
      }</div>`;

      if (slot.polygon && slot.polygon.length >= 3) {
        const poly = slot.polygon.map((p) => [p.lat, p.lng] as [number, number]);
        poly.forEach((pt) => boundsPoints.push(pt));
        L.polygon(poly, {
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: isRestricted ? 0.35 : 0.25,
        })
          .bindTooltip(tooltipHtml, { sticky: true })
          .addTo(group);
      }

      // Small center dot matching each slot color (same style as Moscow Pilot)
      boundsPoints.push([slot.lat, slot.lng]);
      L.circleMarker([slot.lat, slot.lng], {
        radius: 3.5,
        color: '#ffffff',
        weight: 1.2,
        fillColor: color,
        fillOpacity: 1,
      })
        .bindTooltip(tooltipHtml, { sticky: true })
        .addTo(group);
    });

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [28, 28], maxZoom: 19 });
    } else {
      map.setView([area.centerLat, area.centerLng], 18);
    }
  }, [area, hiddenLayers]);

  return <div ref={containerRef} className="w-full h-full min-h-[360px] rounded-2xl overflow-hidden z-0" />;
}

/* ============================================================================
 * Main View: Entity GIS Areas Activation & Site Cameras (VMS)
 * ============================================================================ */
export function EntityGisAreasView({
  state,
  lang,
  onRefreshState,
  onLocateZone,
}: EntityGisAreasViewProps) {
  const isAr = lang === 'ar';
  const [activeSubTab, setActiveSubTab] = useState<'incoming' | 'cameras'>('incoming');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_activation' | 'activated' | 'rejected'>('all');
  const [showApiSpec, setShowApiSpec] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadingGpkg, setUploadingGpkg] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Selected incoming GIS area for the interactive Map & Layers Preview Popup
  const [previewAreaId, setPreviewAreaId] = useState<string | null>(null);
  const [hiddenLayers, setHiddenLayers] = useState<string[]>([]);
  const [satelliteBasemap, setSatelliteBasemap] = useState(false);

  // Per-incoming-area selected Fines & Rules Template + Entity
  const [selectedConfigByArea, setSelectedConfigByArea] = useState<Record<string, string>>({});
  const [selectedEntityByArea, setSelectedEntityByArea] = useState<Record<string, string>>({});

  // Per-parking-area Site Camera integration state
  const [selectedZoneForCameras, setSelectedZoneForCameras] = useState<string>(state.zones[0]?.id || '');
  const [showAddCamForm, setShowAddCamForm] = useState(false);
  const [camName, setCamName] = useState('');
  const [camKind, setCamKind] = useState<CameraUnit['kind']>('Fixed ANPR');
  const [camProtocol, setCamProtocol] = useState<'RTSP' | 'HLS' | 'WebRTC' | 'HTTP-MJPEG'>('RTSP');
  const [camStreamUrl, setCamStreamUrl] = useState('');
  const [camVendor, setCamVendor] = useState('Axis / Hikvision VMS');
  const [camResolution, setCamResolution] = useState('3840x2160 (4K)');
  const [camAnprEnabled, setCamAnprEnabled] = useState(true);
  const [liveStreamCam, setLiveStreamCam] = useState<CameraUnit | null>(null);

  const gpkgInputRef = useRef<HTMLInputElement | null>(null);

  const incomingAreas = state.incomingGisAreas || [];
  const pendingCount = incomingAreas.filter((a) => a.status === 'pending_activation').length;

  const filteredIncoming = useMemo(() => {
    if (statusFilter === 'all') return incomingAreas;
    return incomingAreas.filter((a) => a.status === statusFilter);
  }, [incomingAreas, statusFilter]);

  const previewArea = useMemo(
    () => incomingAreas.find((a) => a.id === previewAreaId) || null,
    [incomingAreas, previewAreaId]
  );

  const activeZoneId = selectedZoneForCameras || state.zones[0]?.id || '';
  const activeZone = state.zones.find((z) => z.id === activeZoneId) || state.zones[0];
  const zoneCameras = useMemo(
    () => state.cameras.filter((c) => c.zoneId === activeZoneId),
    [state.cameras, activeZoneId]
  );

  const openPreviewModal = (area: IncomingGisArea) => {
    setPreviewAreaId(area.id);
    setHiddenLayers([]);
  };

  const toggleLayerVisibility = (layerKey: string) => {
    setHiddenLayers((prev) =>
      prev.includes(layerKey) ? prev.filter((k) => k !== layerKey) : [...prev, layerKey]
    );
  };

  /** Upload a real .gpkg (or .geojson) file — parses all layers exactly like Moscow Pilot & stages in the GIS grid */
  const handleUploadGpkgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingGpkg(true);
    setBanner(null);
    try {
      const lower = file.name.toLowerCase();
      let parseRes: Response;
      if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
        const text = await file.text();
        parseRes = await authFetch('/api/hub/parse-gpkg', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, geojson: JSON.parse(text) }),
        });
      } else {
        const buf = await file.arrayBuffer();
        parseRes = await authFetch(`/api/hub/parse-gpkg?filename=${encodeURIComponent(file.name)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-filename': file.name,
          },
          body: buf,
        });
      }
      const parsed = await parseRes.json();
      if (!parseRes.ok) throw new Error(parsed.error || `Failed to parse ${file.name}`);

      const rawSlots: Array<{
        code?: string;
        type?: ParkingSpace['type'];
        lat: number;
        lng: number;
        polygon?: Array<{ lat: number; lng: number }>;
      }> = Array.isArray(parsed.slots) ? parsed.slots : [];

      const rawGpkgLayers: ZoneGpkgLayer[] = Array.isArray(parsed.layers) ? parsed.layers : [];
      const baseName = file.name.replace(/\.(gpkg|geojson|json)$/i, '').replace(/[_-]+/g, ' ');
      const niceName = baseName.replace(/\b\w/g, (ch) => ch.toUpperCase());
      const zoneCode = `PZ_${baseName.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'GIS'}_${String(Date.now()).slice(-2)}`;

      const stageRes = await authFetch('/api/v1/integrations/gis-areas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceEntityName: 'Guide Digital · LiDAR GPKG Upload',
          sourceVendor: 'OGC GeoPackage (.gpkg) Scanner',
          areaName: niceName,
          areaCode: zoneCode,
          zoneCode,
          emirate: 'UAE',
          mapRevision: 1,
          centerLat: parsed.center?.lat || rawSlots[0]?.lat || 25.4142,
          centerLng: parsed.center?.lng || rawSlots[0]?.lng || 55.4316,
          boundary: Array.isArray(parsed.boundary) ? parsed.boundary : undefined,
          gpkgFilename: file.name,
          gpkgLayers: rawGpkgLayers,
          layers: rawGpkgLayers.map((l) => ({
            name: l.tableName,
            kind:
              l.role === 'boundary'
                ? 'zones'
                : /restrict|no.?park|hydrant|crossroad|forbid/i.test(l.tableName)
                  ? 'restricted_areas'
                  : l.role === 'slots'
                    ? 'parking_slots'
                    : l.role === 'aisles'
                      ? 'roads'
                      : 'other',
            featureCount: l.featureCount,
            rulesApplied: `${l.geometryType} · ${l.crsLabel}`,
          })),
          slots: rawSlots.map((s, idx) => ({
            code: s.code || `PU_${idx + 1}`,
            type: s.type || 'Standard',
            lat: s.lat,
            lng: s.lng,
            polygon: s.polygon,
          })),
          notes: `Imported from ${file.name} (${rawGpkgLayers.length} GIS layers, ${rawSlots.length} features) — ready for map review & activation.`,
        }),
      });
      const staged = await stageRes.json();
      if (!stageRes.ok || !staged.ok) throw new Error(staged.error || 'Failed to stage GPKG area');
      await onRefreshState();
      if (staged.incomingArea?.id) {
        openPreviewModal(staged.incomingArea);
      }
      setBanner({
        tone: 'ok',
        text: isAr
          ? `تم تحليل ملف ${file.name} (${rawGpkgLayers.length} طبقات و ${rawSlots.length} موقف) — راجع الخريطة ثم اعتمد التفعيل.`
          : `Parsed ${file.name} (${rawGpkgLayers.length} layers, ${rawSlots.length} features) — inspect the map & layers before approving.`,
      });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to import GeoPackage file',
      });
    } finally {
      setUploadingGpkg(false);
    }
  };

  const handleSimulateEntityPush = async (preset: 'ajman_corniche' | 'al_jurf') => {
    setBusyId(`sim-${preset}`);
    setBanner(null);
    try {
      const res = await authFetch('/api/hub/incoming-gis-areas/simulate-entity-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Simulation failed');
      await onRefreshState();
      if (json.incomingArea?.id) {
        openPreviewModal(json.incomingArea);
      }
      setBanner({
        tone: 'ok',
        text: isAr
          ? `تم استلام حزمة GIS/LiDAR الجديدة (${json.incomingArea.areaName}) — راجع الخريطة والطبقات قبل التفعيل.`
          : `Received new LiDAR GIS package "${json.incomingArea.areaName}" (${json.incomingArea.gpkgFilename}) — inspect map & layers to approve.`,
      });
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : 'Failed to simulate push' });
    } finally {
      setBusyId(null);
    }
  };

  const handleActivateArea = async (area: IncomingGisArea) => {
    setBusyId(area.id);
    setBanner(null);
    const configId = selectedConfigByArea[area.id] || state.activeConfigId || state.configs[0]?.id;
    const entityId = selectedEntityByArea[area.id] || state.entities?.[0]?.id;
    try {
      const res = await authFetch(`/api/hub/incoming-gis-areas/${encodeURIComponent(area.id)}/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ configId, entityId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Activation failed');
      await onRefreshState();
      setPreviewAreaId(null);
      setBanner({
        tone: 'ok',
        text: isAr
          ? `تم اعتماد وتفعيل "${area.areaName}" بنجاح بجميع طبقاتها ومواقفها وقالب الغرامات.`
          : `Approved & activated "${area.areaName}" — live across Digital Twin, Operations, Field Inspector & Customer App.`,
      });
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : 'Activation failed' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectArea = async (area: IncomingGisArea) => {
    setBusyId(area.id);
    try {
      await authFetch(`/api/hub/incoming-gis-areas/${encodeURIComponent(area.id)}/reject`, {
        method: 'POST',
      });
      await onRefreshState();
      setPreviewAreaId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleAddSiteCamera = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeZoneId) return;
    setBusyId('add-cam');
    setBanner(null);
    try {
      const res = await authFetch(`/api/hub/zones/${encodeURIComponent(activeZoneId)}/cameras`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: camName.trim() || `${activeZone?.name || activeZoneId} · Site Cam`,
          kind: camKind,
          streamProtocol: camProtocol,
          streamUrl: camStreamUrl.trim() || undefined,
          vendor: camVendor.trim() || 'Axis / Hikvision VMS',
          resolution: camResolution,
          anprEnabled: camAnprEnabled,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Failed to add camera');
      setCamName('');
      setCamStreamUrl('');
      setShowAddCamForm(false);
      await onRefreshState();
      setBanner({
        tone: 'ok',
        text: isAr
          ? `تم ربط الكاميرا "${json.camera.name}" بالبث المباشر داخل ${activeZone?.name}.`
          : `Integrated camera "${json.camera.name}" (${json.camera.streamProtocol}) into ${activeZone?.name}.`,
      });
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : 'Failed to integrate camera' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCamera = async (camId: string) => {
    setBusyId(`del-${camId}`);
    try {
      await authFetch(`/api/hub/cameras/${encodeURIComponent(camId)}`, { method: 'DELETE' });
      await onRefreshState();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Hidden Real .gpkg File Input */}
      <input
        ref={gpkgInputRef}
        type="file"
        accept=".gpkg,.geojson,.json"
        onChange={handleUploadGpkgFile}
        className="hidden"
      />

      {/* Clean Header Bar */}
      <div className="rounded-3xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0054A6] to-cyan-500 text-white flex items-center justify-center shadow-sm">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                {pickLang(lang, {
                  en: 'Entity GIS Areas Activation & Site Cameras (VMS)',
                  ar: 'تفعيل مناطق GIS الواردة وإدارة كاميرات المواقع (VMS)',
                })}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pickLang(lang, {
                  en: 'Inspect LiDAR-scanned .gpkg layers & slots on the map before approving, assign Fines & Rules Templates, and manage site live cameras.',
                  ar: 'استعرض ملفات .gpkg وطبقات المسح بالليدار والمواقف على الخريطة قبل الاعتماد، واختر قالب الغرامات وأدر كاميرات المواقع.',
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setActiveSubTab('incoming')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === 'incoming'
                  ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-sky-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{isAr ? 'مناطق GIS الواردة' : 'Incoming GIS Areas'}</span>
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-mono">
                  {pendingCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('cameras')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === 'cameras'
                  ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-sky-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>{isAr ? 'كاميرات المواقع (VMS)' : 'Site Cameras (VMS)'}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-mono">
                {state.cameras.length}
              </span>
            </button>
          </div>
        </div>

        {banner && (
          <div
            className={`mt-3 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 ${
              banner.tone === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ===================== SUB-TAB 1: SIMPLE CLEAN GRID OF INCOMING GIS / GPKG AREAS ===================== */}
      {activeSubTab === 'incoming' && (
        <div className="space-y-4">
          {/* Action & Filter Toolbar */}
          <div className="rounded-2xl bg-white/85 dark:bg-slate-900/85 border border-slate-200/80 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: isAr ? 'الكل' : 'All', count: incomingAreas.length },
                  { id: 'pending_activation', label: isAr ? 'بانتظار الاعتماد' : 'Pending', count: pendingCount },
                  {
                    id: 'activated',
                    label: isAr ? 'مفعّلة' : 'Activated',
                    count: incomingAreas.filter((a) => a.status === 'activated').length,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    statusFilter === f.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80'
                  }`}
                >
                  {f.label} <span className="font-mono opacity-75">({f.count})</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={uploadingGpkg}
                onClick={() => gpkgInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingGpkg
                    ? isAr ? 'جاري تحليل .gpkg...' : 'Parsing .gpkg...'
                    : isAr ? 'رفع ملف GPKG للمراجعة' : 'Import .gpkg File'}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => handleSimulateEntityPush('ajman_corniche')}
                className="px-3 py-2 rounded-xl bg-[#0054A6] hover:bg-[#004282] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'محاكاة إرسال Guide Digital' : 'Simulate Guide Digital LiDAR'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowApiSpec((v) => !v)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-sky-600" />
                <span>API</span>
              </button>
            </div>
          </div>

          {showApiSpec && (
            <div className="rounded-2xl bg-slate-950 text-sky-100 p-4 text-[11px] font-mono overflow-x-auto border border-slate-800">
              <div className="text-emerald-400 font-bold mb-1.5">
                POST /api/v1/integrations/gis-areas &nbsp;|&nbsp; POST /api/hub/parse-gpkg?filename=area.gpkg
              </div>
              <pre>{`{
  "sourceEntityName": "Guide Digital · LiDAR Scanning",
  "gpkgFilename": "ajman_corniche_lidar_rev3.gpkg",
  "areaName": "Ajman Corniche Sector B",
  "zoneCode": "PZ_AC2",
  "centerLat": 25.4142, "centerLng": 55.4316,
  "slots": [{ "code": "PU_1", "type": "Standard", "lat": 25.4142, "lng": 55.4316, "polygon": [...] }]
}`}</pre>
            </div>
          )}

          {/* Clean 3-Column Grid of Incoming GIS / LiDAR Areas */}
          {filteredIncoming.length === 0 ? (
            <div className="rounded-3xl bg-white/85 dark:bg-slate-900/85 border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
              <Layers className="w-10 h-10 text-slate-400 mx-auto" />
              <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                {isAr ? 'لا توجد مناطق GIS واردة حالياً' : 'No Incoming GIS Areas Yet'}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {isAr
                  ? 'ارفع ملف .gpkg أو استلم مسح LiDAR من أي جهة متكاملة لمعاينة الخريطة والمواقف والطبقات في نافذة تفاعلية قبل الاعتماد.'
                  : 'Import a .gpkg file (same as Moscow Pilot) or receive a LiDAR scan from a partner entity to inspect all layers & slots on the map before approving.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredIncoming.map((area) => {
                const parkable = area.bayMix.standard + area.bayMix.pod + area.bayMix.ev + area.bayMix.premium;
                const isPending = area.status === 'pending_activation';
                const isActivated = area.status === 'activated';

                return (
                  <div
                    key={area.id}
                    onClick={() => openPreviewModal(area)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openPreviewModal(area);
                      }
                    }}
                    className="group rounded-3xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/85 dark:border-slate-800 hover:border-[#0054A6] dark:hover:border-sky-500 p-4 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-2.5">
                      {/* Top Row: Status + Zone Code */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono text-[10.5px] font-extrabold">
                          {area.zoneCode}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            isPending
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : isActivated
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {isPending
                            ? isAr ? 'بانتظار الاعتماد' : 'Pending Review'
                            : isActivated
                              ? isAr ? 'مفعّلة' : 'Activated'
                              : isAr ? 'مرفوضة' : 'Rejected'}
                        </span>
                      </div>

                      {/* Title & Partner */}
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-[#0054A6] dark:group-hover:text-sky-400 transition-colors">
                          {isAr && area.areaNameAr ? area.areaNameAr : area.areaName}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {area.sourceEntityName} · {area.sourceVendor}
                        </p>
                      </div>

                      {/* GPKG File Badge */}
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sky-50/90 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-800/60 text-[10.5px] font-mono font-bold text-sky-800 dark:text-sky-300 max-w-full truncate">
                        <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {area.gpkgFilename || `${area.zoneCode.toLowerCase()}_lidar_rev${area.mapRevision}.gpkg`}
                        </span>
                      </div>

                      {/* Compact 3-Stat Grid */}
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/60 dark:border-emerald-900/50 p-2 text-center">
                          <div className="text-sm font-extrabold font-mono text-emerald-700 dark:text-emerald-300">
                            {parkable}
                          </div>
                          <div className="text-[9.5px] font-bold text-slate-500">{isAr ? 'مواقف' : 'Slots'}</div>
                        </div>
                        <div className="rounded-xl bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 p-2 text-center">
                          <div className="text-sm font-extrabold font-mono text-slate-700 dark:text-slate-200">
                            {area.bayMix.restricted}
                          </div>
                          <div className="text-[9.5px] font-bold text-slate-500">{isAr ? 'محظورة' : 'Restricted'}</div>
                        </div>
                        <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/60 dark:border-sky-900/50 p-2 text-center">
                          <div className="text-sm font-extrabold font-mono text-sky-700 dark:text-sky-300">
                            {area.gpkgLayers?.length || area.layers.length}
                          </div>
                          <div className="text-[9.5px] font-bold text-slate-500">{isAr ? 'طبقات GIS' : 'Layers'}</div>
                        </div>
                      </div>
                    </div>

                    {/* Footer CTA */}
                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-extrabold text-[#0054A6] dark:text-sky-400">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>
                          {isPending
                            ? isAr ? 'فتح الخريطة والمراجعة للاعتماد' : 'Open GIS Map & Approve'
                            : isAr ? 'معاينة الخريطة والطبقات' : 'Inspect GIS Map & Layers'}
                        </span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">Rev {area.mapRevision}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================== SUB-TAB 2: PER-PARKING-AREA SITE CAMERAS (VMS) ===================== */}
      {activeSubTab === 'cameras' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
              {isAr ? 'اختر منطقة المواقف' : 'Select Parking Area'}
            </div>
            {state.zones.map((z) => {
              const count = state.cameras.filter((c) => c.zoneId === z.id).length;
              const active = z.id === activeZoneId;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => {
                    setSelectedZoneForCameras(z.id);
                    setShowAddCamForm(false);
                  }}
                  className={`w-full text-start p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-[#0054A6] text-white border-[#0054A6] shadow-sm'
                      : 'bg-white/90 dark:bg-slate-900/90 border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:border-sky-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold truncate">{z.name}</div>
                    <div className={`text-[10.5px] font-mono ${active ? 'text-sky-100' : 'text-slate-500'}`}>
                      {z.code} · {z.areaName || z.entityName || 'Active Site'}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-extrabold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {count} {isAr ? 'كاميرا' : 'cams'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-3xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Video className="w-4 h-4 text-[#0054A6]" />
                    <span>{activeZone?.name || activeZoneId} — {isAr ? 'نظام إدارة الكاميرات والبث المباشر' : 'Site Cameras & Live Stream VMS'}</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isAr
                      ? 'ربط كاميرات الموقع عبر RTSP / HLS / WebRTC مع دعم البث المباشر وقراءة اللوحات ANPR.'
                      : 'Integrate site cameras via RTSP, HLS, WebRTC, or HTTP-MJPEG with live stream HUD and ANPR.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddCamForm((v) => !v)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إضافة وربط كاميرا' : 'Integrate Site Camera'}</span>
                </button>
              </div>

              {showAddCamForm && (
                <form
                  onSubmit={handleAddSiteCamera}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        {isAr ? 'اسم الكاميرا' : 'Camera Name'}
                      </label>
                      <input
                        type="text"
                        required
                        value={camName}
                        onChange={(e) => setCamName(e.target.value)}
                        placeholder="e.g. Gate A Entry ANPR Cam"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        {isAr ? 'نوع الكاميرا' : 'Camera Type'}
                      </label>
                      <select
                        value={camKind}
                        onChange={(e) => setCamKind(e.target.value as CameraUnit['kind'])}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        <option value="Fixed ANPR">Fixed ANPR</option>
                        <option value="Overhead Occupancy">Overhead Occupancy</option>
                        <option value="PTZ Patrol">PTZ Patrol</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        {isAr ? 'بروتوكول البث' : 'Stream Protocol'}
                      </label>
                      <select
                        value={camProtocol}
                        onChange={(e) => setCamProtocol(e.target.value as 'RTSP' | 'HLS' | 'WebRTC' | 'HTTP-MJPEG')}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      >
                        <option value="RTSP">RTSP</option>
                        <option value="HLS">HLS (.m3u8)</option>
                        <option value="WebRTC">WebRTC</option>
                        <option value="HTTP-MJPEG">HTTP-MJPEG</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        {isAr ? 'الدقة والشركة المصنعة' : 'Resolution & Vendor'}
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={camResolution}
                          onChange={(e) => setCamResolution(e.target.value)}
                          className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                        />
                        <input
                          type="text"
                          value={camVendor}
                          onChange={(e) => setCamVendor(e.target.value)}
                          className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                        />
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      {isAr ? 'رابط البث المباشر (Stream URL)' : 'Live Stream Endpoint URL'}
                    </label>
                    <input
                      type="text"
                      value={camStreamUrl}
                      onChange={(e) => setCamStreamUrl(e.target.value)}
                      placeholder={`rtsp://vms.saaed.ae:554/sites/${activeZoneId.toLowerCase()}/cam-02`}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={camAnprEnabled}
                        onChange={(e) => setCamAnprEnabled(e.target.checked)}
                        className="rounded"
                      />
                      <span>{isAr ? 'تفعيل قراءة اللوحات ANPR تلقائياً' : 'Enable Automated ANPR Plate Reading'}</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddCamForm(false)}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
                      >
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === 'add-cam'}
                        className="px-4 py-1.5 rounded-xl bg-[#0054A6] text-white text-xs font-extrabold cursor-pointer"
                      >
                        {isAr ? 'حفظ وربط البث' : 'Save & Connect Stream'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {zoneCameras.map((cam) => (
                  <div
                    key={cam.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 overflow-hidden"
                  >
                    <div className="relative h-36 bg-slate-900">
                      <img src={cam.feedImage} alt={cam.name} className="w-full h-full object-cover opacity-85" />
                      <div className="absolute top-2 start-2 flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[9.5px] font-extrabold inline-flex items-center gap-1">
                          <Radio className="w-2.5 h-2.5 animate-pulse" /> LIVE
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-950/75 text-sky-200 text-[9.5px] font-mono font-bold">
                          {cam.streamProtocol || 'RTSP'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLiveStreamCam(cam)}
                        className="absolute bottom-2 end-2 px-2.5 py-1.5 rounded-xl bg-white/95 text-slate-900 text-[10.5px] font-extrabold inline-flex items-center gap-1 shadow cursor-pointer hover:bg-emerald-500 hover:text-white transition-colors"
                      >
                        <Play className="w-3 h-3" />
                        <span>{isAr ? 'فتح البث المباشر' : 'Open Live Stream'}</span>
                      </button>
                    </div>
                    <div className="p-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{cam.name}</div>
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {cam.streamUrl || `rtsp://vms.saaed.ae:554/live/${cam.id}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCamera(cam.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title={isAr ? 'إزالة الكاميرا' : 'Remove camera'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>{cam.kind} · {cam.resolution || '4K'}</span>
                        <span className={cam.anprEnabled ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                          {cam.anprEnabled ? 'ANPR Active' : 'Video Only'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== INTERACTIVE GIS MAP & LAYERS PREVIEW POPUP (BEFORE APPROVAL) ===================== */}
      {previewArea &&
        createPortal(
          <div
            className="fixed inset-0 z-[1300] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
            onClick={() => !busyId && setPreviewAreaId(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-6xl max-h-[92vh] rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
            >
              {/* Popup Header */}
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/90 dark:bg-slate-950/60 shrink-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {isAr && previewArea.areaNameAr ? previewArea.areaNameAr : previewArea.areaName}
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 font-mono text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
                      {previewArea.zoneCode}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-mono text-[10.5px] font-bold">
                      <FileCode2 className="w-3 h-3" />
                      {previewArea.gpkgFilename || `${previewArea.zoneCode.toLowerCase()}.gpkg`}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {previewArea.sourceEntityName} · {previewArea.sourceVendor} · Rev {previewArea.mapRevision}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSatelliteBasemap((s) => !s)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      satelliteBasemap
                        ? 'bg-[#0054A6] text-white border-[#0054A6]'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Satellite className="w-3.5 h-3.5" />
                    <span>{satelliteBasemap ? (isAr ? 'قمر صناعي' : 'Satellite') : isAr ? 'خريطة' : 'Street Map'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewAreaId(null)}
                    className="w-8 h-8 rounded-xl bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Popup Body: Interactive Map Left + Layers & Approval Controls Right */}
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
                {/* Left 7 Cols: Live Interactive GPKG / LiDAR Map */}
                <div className="lg:col-span-7 p-4 flex flex-col gap-3 min-h-[380px] lg:min-h-0">
                  <div className="flex-1 min-h-[340px] relative rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-inner">
                    <GisAreaLeafletPreviewMap
                      area={previewArea}
                      hiddenLayers={hiddenLayers}
                      satellite={satelliteBasemap}
                    />
                  </div>

                  {/* Interactive Layer Legend & Toggle Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleLayerVisibility('__slots__')}
                      className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        hiddenLayers.includes('__slots__')
                          ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {hiddenLayers.includes('__slots__') ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>
                        {isAr ? 'المواقف المتاحة' : 'Parkable Slots'} (
                        {previewArea.bayMix.standard + previewArea.bayMix.ev + previewArea.bayMix.pod + previewArea.bayMix.premium})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLayerVisibility('__restricted__')}
                      className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        hiddenLayers.includes('__restricted__')
                          ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                          : 'bg-slate-200/80 text-slate-800 border-slate-300'
                      }`}
                    >
                      {hiddenLayers.includes('__restricted__') ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>
                        {isAr ? 'المناطق المحظورة' : 'Restricted Zones'} ({previewArea.bayMix.restricted})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLayerVisibility('zone_boundary')}
                      className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        hiddenLayers.includes('zone_boundary')
                          ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                          : 'bg-sky-50 text-sky-800 border-sky-200'
                      }`}
                    >
                      {hiddenLayers.includes('zone_boundary') ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{isAr ? 'حدود المنطقة' : 'Zone Geofence'}</span>
                    </button>
                    {(previewArea.gpkgLayers || []).map((gl) => {
                      const isHidden = hiddenLayers.includes(gl.tableName);
                      return (
                        <button
                          key={gl.tableName}
                          type="button"
                          onClick={() => toggleLayerVisibility(gl.tableName)}
                          className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                            isHidden
                              ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: gl.colorHex || '#0EA5E9' }} />
                          <span>{gl.tableName} ({gl.featureCount})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right 5 Cols: Extracted GPKG Layers, Fines Template & Approve Actions */}
                <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-s border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-4 lg:overflow-y-auto">
                  <div className="space-y-4">
                    {/* Bay Mix Breakdown */}
                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      {[
                        { label: 'Std', val: previewArea.bayMix.standard, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
                        { label: 'EV', val: previewArea.bayMix.ev, cls: 'bg-sky-50 text-sky-800 border-sky-200' },
                        { label: 'POD', val: previewArea.bayMix.pod, cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
                        { label: 'Prem', val: previewArea.bayMix.premium, cls: 'bg-amber-50 text-amber-800 border-amber-200' },
                        { label: 'Restr', val: previewArea.bayMix.restricted, cls: 'bg-slate-100 text-slate-700 border-slate-300' },
                      ].map((b) => (
                        <div key={b.label} className={`rounded-xl border p-2 ${b.cls}`}>
                          <div className="font-mono text-sm font-extrabold">{b.val}</div>
                          <div className="text-[9.5px] font-bold">{b.label}</div>
                        </div>
                      ))}
                    </div>

                    {/* Extracted GPKG Layers List */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        {isAr ? 'طبقات ملف GPKG والقواعد المستخرجة' : 'Extracted GPKG Layers & Rules'}
                      </div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pe-1">
                        {previewArea.layers.map((layer) => (
                          <div
                            key={layer.name}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-slate-800 dark:text-slate-100 truncate">
                                {layer.name}
                              </div>
                              {layer.rulesApplied && (
                                <div className="text-[10px] text-slate-500 truncate">{layer.rulesApplied}</div>
                              )}
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[10px] font-extrabold shrink-0">
                              {layer.featureCount}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Template Assignment & Approval Form */}
                    {previewArea.status === 'pending_activation' ? (
                      (() => {
                        const chosenCfgId =
                          selectedConfigByArea[previewArea.id] ||
                          previewArea.selectedConfigId ||
                          state.activeConfigId ||
                          state.configs[0]?.id ||
                          '';
                        const chosenCfg = state.configs.find((c) => c.id === chosenCfgId) || state.configs[0];
                        const chosenEntityId =
                          selectedEntityByArea[previewArea.id] ||
                          previewArea.selectedEntityId ||
                          state.entities?.[0]?.id ||
                          '';
                        return (
                          <div className="rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/60 p-3.5 space-y-3">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <ShieldCheck className="w-4 h-4 text-[#0054A6]" />
                              <span>{isAr ? 'اختر قالب الغرامات والقواعد للتفعيل' : 'Assign Fines & Rules Template'}</span>
                            </div>
                            <div className="space-y-2.5">
                              <div>
                                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  {isAr ? 'قالب الغرامات والقواعد' : 'Fines & Rules Template'}
                                </label>
                                <select
                                  value={chosenCfgId}
                                  onChange={(e) =>
                                    setSelectedConfigByArea((p) => ({ ...p, [previewArea.id]: e.target.value }))
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                                >
                                  {state.configs.map((cfg) => (
                                    <option key={cfg.id} value={cfg.id}>
                                      {cfg.name} (Non-Pay: {cfg.fines.nonPaymentAed} AED · Grace: {cfg.enforcement.initialGraceMin}m)
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  {isAr ? 'الجهة المالكة للمنطقة' : 'Owning Entity'}
                                </label>
                                <select
                                  value={chosenEntityId}
                                  onChange={(e) =>
                                    setSelectedEntityByArea((p) => ({ ...p, [previewArea.id]: e.target.value }))
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                                >
                                  {(state.entities || []).map((ent) => (
                                    <option key={ent.id} value={ent.id}>
                                      {ent.name} ({ent.type})
                                    </option>
                                  ))}
                                </select>
                              </div>
                              {chosenCfg && (
                                <div className="text-[10.5px] font-mono text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/70 rounded-xl p-2 border border-slate-200/70 dark:border-slate-800">
                                  Unpaid: <b>{chosenCfg.fines.nonPaymentAed} AED</b> · POD: <b>{chosenCfg.fines.podMisuseAed} AED</b> · Restricted:{' '}
                                  <b>{chosenCfg.fines.restrictedZoneAed} AED</b>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 p-3.5 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                        {previewArea.status === 'activated'
                          ? isAr
                            ? `تم تفعيل المنطقة (${previewArea.activatedZoneId}) بواسطة ${previewArea.activatedBy}`
                            : `Activated as ${previewArea.activatedZoneId} by ${previewArea.activatedBy}`
                          : isAr
                            ? 'تم رفض هذه المنطقة'
                            : 'This incoming GIS area was rejected.'}
                      </div>
                    )}
                  </div>

                  {/* Sticky Popup Footer Buttons */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0">
                    {previewArea.status === 'pending_activation' ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === previewArea.id}
                          onClick={() => handleRejectArea(previewArea)}
                          className="px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          {isAr ? 'رفض' : 'Reject'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === previewArea.id}
                          onClick={() => handleActivateArea(previewArea)}
                          className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {busyId === previewArea.id
                              ? isAr ? 'جاري التفعيل...' : 'Activating...'
                              : isAr ? 'اعتماد وتفعيل منطقة المواقف' : 'Approve & Activate Parking Area'}
                          </span>
                        </button>
                      </>
                    ) : previewArea.activatedZoneId && onLocateZone ? (
                      <button
                        type="button"
                        onClick={() => {
                          const zId = previewArea.activatedZoneId!;
                          setPreviewAreaId(null);
                          onLocateZone(zId);
                        }}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#0054A6] hover:bg-[#004282] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <MapPin className="w-4 h-4" />
                        <span>{isAr ? 'فتح المنطقة على الخريطة الحية' : 'Open Activated Area on Live Map'}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Live Stream HUD Modal */}
      {liveStreamCam &&
        createPortal(
          <div
            className="fixed inset-0 z-[1300] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setLiveStreamCam(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-3xl bg-slate-950 border border-slate-800 overflow-hidden shadow-2xl text-white"
            >
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-sm font-extrabold">{liveStreamCam.name}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-mono text-[10px]">
                    {liveStreamCam.streamProtocol || 'RTSP'} · {liveStreamCam.fps} FPS
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setLiveStreamCam(null)}
                  className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative aspect-video bg-black">
                <img src={liveStreamCam.feedImage} alt={liveStreamCam.name} className="w-full h-full object-cover" />
                <div className="absolute bottom-3 start-3 end-3 px-3.5 py-2 rounded-xl bg-slate-950/80 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-emerald-300 truncate">
                    {liveStreamCam.streamUrl || `rtsp://vms.saaed.ae:554/live/${liveStreamCam.id}`}
                  </span>
                  <span className="text-slate-300">
                    {liveStreamCam.resolution || '3840x2160'} · {liveStreamCam.bitrateKbps} kbps
                  </span>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
