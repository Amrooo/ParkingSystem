import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, LocateFixed } from 'lucide-react';
import type { ParkingSpace, ParkingZone } from '../types/parkingHub';

export type HeatmapMode = 'pressure' | 'compliance' | 'non_compliance' | 'status';

interface HeatZoneMetric {
  zoneId: string;
  code: string;
  name: string;
  parkingMode?: string;
  totalBays: number;
  free: number;
  occupied: number;
  compliant: number;
  nonCompliant: number;
  violationBays: number;
  openCases: number;
  pressurePct: number;
  compliancePct: number;
  nonCompliancePct: number;
}

interface ParkingHeatmapMapProps {
  zones: ParkingZone[];
  spaces?: ParkingSpace[];
  metrics: HeatZoneMetric[];
  mode: HeatmapMode;
  isAr?: boolean;
  onSelectZone?: (zoneId: string) => void;
}

function getHeatColor(pct: number, invertGood = false): {
  stroke: string;
  fill: string;
  glow: string;
  tier: string;
} {
  const score = invertGood ? 100 - pct : pct;
  if (score >= 70) {
    return { stroke: '#E11D48', fill: '#F43F5E', glow: 'rgba(244, 63, 94, 0.52)', tier: 'High' };
  }
  if (score >= 40) {
    return { stroke: '#D97706', fill: '#F59E0B', glow: 'rgba(245, 158, 11, 0.48)', tier: 'Medium' };
  }
  return { stroke: '#059669', fill: '#10B981', glow: 'rgba(16, 185, 129, 0.42)', tier: 'Low' };
}

function bayPointColor(sp: ParkingSpace, mode: HeatmapMode): string | null {
  if ((sp.type as string) === 'Restricted') return '#E11D48';
  if (mode === 'pressure') {
    if (sp.status === 'free') return '#10B981';
    if (sp.status === 'violation') return '#E11D48';
    return '#F97316';
  }
  if (mode === 'compliance') {
    if (sp.status === 'free') return null;
    if (sp.paymentStatus === 'paid' || sp.paymentStatus === 'permit' || sp.paymentStatus === 'grace_period') {
      return '#10B981';
    }
    return '#E11D48';
  }
  if (mode === 'non_compliance') {
    if (sp.status === 'violation' || (sp.status !== 'free' && sp.paymentStatus !== 'paid' && sp.paymentStatus !== 'permit' && sp.paymentStatus !== 'grace_period')) {
      return '#E11D48';
    }
    return null;
  }
  // status mode
  if (sp.status === 'violation') return '#E11D48';
  if (sp.status === 'awaiting_review') return '#F59E0B';
  if (sp.status === 'occupied') return '#0284C7';
  return '#10B981';
}

function fallbackCirclePoly(lat: number, lng: number, radiusM = 45): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    pts.push([lat + Math.sin(a) * dLat, lng + Math.cos(a) * dLng]);
  }
  return pts;
}

export const ParkingHeatmapMap: React.FC<ParkingHeatmapMapProps> = ({
  zones,
  spaces = [],
  metrics,
  mode,
  isAr = false,
  onSelectZone,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const [baseStyle, setBaseStyle] = useState<'map' | 'satellite'>('satellite');
  const [focusedZoneId, setFocusedZoneId] = useState<string | null>(null);

  const metricByZone = useMemo(() => {
    const m = new Map<string, HeatZoneMetric>();
    metrics.forEach((item) => m.set(item.zoneId, item));
    return m;
  }, [metrics]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const firstValid = zones.find((z) => Number.isFinite(z.lat) && Number.isFinite(z.lng));
    const map = L.map(containerRef.current, {
      center: [firstValid?.lat ?? 24.4945, firstValid?.lng ?? 54.3695],
      zoom: 15,
      zoomControl: true,
    });

    const group = L.layerGroup().addTo(map);
    overlayGroupRef.current = group;
    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      overlayGroupRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Swap Map / Satellite tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const url =
      baseStyle === 'satellite'
        ? 'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}'
        : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
    tileLayerRef.current = L.tileLayer(url, {
      maxZoom: 21,
      attribution: baseStyle === 'satellite' ? '© Google Satellite' : '© OpenStreetMap · CARTO',
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [baseStyle]);

  // Draw dynamic geofence polygons + thermal glow heat layer + bay heat dots
  useEffect(() => {
    const map = mapRef.current;
    const group = overlayGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const allBounds: L.LatLngExpression[] = [];

    zones.forEach((z) => {
      const m = metricByZone.get(z.id);
      const pct = m
        ? mode === 'pressure'
          ? m.pressurePct
          : mode === 'compliance'
            ? m.compliancePct
            : mode === 'non_compliance'
              ? m.nonCompliancePct
              : m.pressurePct
        : 0;
      const heat = getHeatColor(pct, mode === 'compliance');

      const lat = z.lat ?? z.polygon?.[0]?.lat;
      const lng = z.lng ?? z.polygon?.[0]?.lng;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const polyCoords: Array<[number, number]> =
        z.polygon && z.polygon.length >= 3
          ? z.polygon.map((p) => [p.lat, p.lng])
          : fallbackCirclePoly(lat!, lng!, 50);

      polyCoords.forEach((pt) => allBounds.push(pt));

      // Compute centroid for thermal radial glow rings
      const cLat = polyCoords.reduce((s, p) => s + p[0], 0) / polyCoords.length;
      const cLng = polyCoords.reduce((s, p) => s + p[1], 0) / polyCoords.length;

      // Soft multi-layer radial thermal glow underneath geofence outline
      [1.0, 0.65, 0.35].forEach((scale, idx) => {
        L.circle([cLat, cLng], {
          radius: (28 + (m?.totalBays || 10) * 1.1) * scale,
          stroke: false,
          fillColor: heat.fill,
          fillOpacity: idx === 0 ? 0.14 : idx === 1 ? 0.22 : 0.30,
          interactive: false,
        }).addTo(group);
      });

      // Actual Parking Geofence Polygon with dynamic heat coloring
      const poly = L.polygon(polyCoords, {
        color: heat.stroke,
        weight: focusedZoneId === z.id ? 4 : 2.5,
        dashArray: z.parkingMode === 'closed' ? undefined : '6 5',
        fillColor: heat.fill,
        fillOpacity: mode === 'status' ? 0.18 : 0.34,
      }).addTo(group);

      const modeLabel =
        mode === 'pressure'
          ? isAr ? 'الضغط' : 'Demand'
          : mode === 'compliance'
            ? isAr ? 'الانضباط' : 'Compliance'
            : mode === 'non_compliance'
              ? isAr ? 'عدم الالتزام' : 'Non-Compliance'
              : isAr ? 'الإشغال' : 'Occupancy';

      poly.bindPopup(`
        <div style="font-family:system-ui,sans-serif;min-width:190px;padding:2px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
            <strong style="font-size:12px;color:#0F2942">${z.code || z.id}</strong>
            <span style="padding:2px 8px;border-radius:999px;background:${heat.fill};color:#fff;font-weight:800;font-size:11px">${pct}%</span>
          </div>
          <div style="font-size:12px;font-weight:700;color:#1E293B;margin-bottom:6px">${z.name}</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;text-align:center;font-size:10.5px">
            <div style="background:#ECFDF5;padding:4px;border-radius:6px;color:#047857"><strong>${m?.free ?? 0}</strong><br/>Free</div>
            <div style="background:#EFF6FF;padding:4px;border-radius:6px;color:#0054A6"><strong>${m?.compliant ?? 0}</strong><br/>Paid</div>
            <div style="background:#FFF1F2;padding:4px;border-radius:6px;color:#BE123C"><strong>${m?.nonCompliant ?? 0}</strong><br/>Unpaid</div>
          </div>
          <div style="margin-top:6px;font-size:10px;color:#64748B">${modeLabel}: <strong>${pct}%</strong> · ${z.parkingMode === 'closed' ? 'Closed Lot' : 'Open Lot'}</div>
        </div>
      `);

      poly.on('click', () => {
        setFocusedZoneId(z.id);
        onSelectZone?.(z.id);
      });

      // Individual bay thermal dots inside the geofence
      const zSpaces = spaces.filter((s) => s.zoneId === z.id && Number.isFinite(s.lat) && Number.isFinite(s.lng));
      zSpaces.forEach((sp) => {
        const dotColor = bayPointColor(sp, mode);
        if (!dotColor) return;
        // Soft halo glow per bay
        L.circleMarker([sp.lat!, sp.lng!], {
          radius: 13,
          stroke: false,
          fillColor: dotColor,
          fillOpacity: 0.28,
          interactive: false,
        }).addTo(group);
        L.circleMarker([sp.lat!, sp.lng!], {
          radius: 5.5,
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: dotColor,
          fillOpacity: 0.96,
        })
          .bindTooltip(`${sp.code} · ${sp.status}${sp.plate ? ` · ${sp.plate}` : ''}`)
          .addTo(group);
      });

      // Floating percentage badge anchored at polygon centroid
      const badgeHtml = `
        <div style="transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;background:rgba(15,23,42,0.9);color:#fff;border:2px solid ${heat.stroke};box-shadow:0 6px 18px rgba(0,0,0,0.35);white-space:nowrap;font-family:system-ui,sans-serif">
          <span style="font-size:10.5px;font-weight:800;letter-spacing:0.02em">${z.code || z.id}</span>
          <span style="padding:1px 6px;border-radius:999px;background:${heat.fill};font-size:10.5px;font-weight:900;font-family:monospace">${pct}%</span>
        </div>
      `;
      L.marker([cLat, cLng], {
        icon: L.divIcon({
          className: '',
          html: badgeHtml,
          iconSize: [0, 0],
        }),
        zIndexOffset: 1000,
        interactive: false,
      }).addTo(group);
    });

    if (!focusedZoneId && allBounds.length >= 2) {
      map.fitBounds(L.latLngBounds(allBounds).pad(0.18), { maxZoom: 17 });
    }
  }, [zones, spaces, metricByZone, mode, focusedZoneId, isAr]);

  const flyToZone = (z: ParkingZone) => {
    const map = mapRef.current;
    if (!map) return;
    setFocusedZoneId(z.id);
    if (z.polygon && z.polygon.length >= 3) {
      const bounds = L.latLngBounds(z.polygon.map((p) => [p.lat, p.lng] as [number, number]));
      map.flyToBounds(bounds.pad(0.35), { duration: 0.7, maxZoom: 19 });
    } else if (Number.isFinite(z.lat) && Number.isFinite(z.lng)) {
      map.flyTo([z.lat!, z.lng!], 18, { duration: 0.7 });
    }
  };

  const fitAll = () => {
    const map = mapRef.current;
    if (!map) return;
    setFocusedZoneId(null);
    const pts: Array<[number, number]> = [];
    zones.forEach((z) => {
      if (z.polygon && z.polygon.length >= 3) {
        z.polygon.forEach((p) => pts.push([p.lat, p.lng]));
      } else if (Number.isFinite(z.lat) && Number.isFinite(z.lng)) {
        pts.push([z.lat!, z.lng!]);
      }
    });
    if (pts.length >= 2) {
      map.flyToBounds(L.latLngBounds(pts).pad(0.18), { duration: 0.6, maxZoom: 17 });
    }
  };

  return (
    <div className="rounded-[24px] overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg">
      {/* Zone Quick-Jump Strip */}
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={fitAll}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-all ${
              !focusedZoneId
                ? 'bg-[#0F2942] text-white border-[#0F2942]'
                : 'bg-white dark:bg-slate-800 text-slate-600 border-slate-200 dark:border-slate-700'
            }`}
          >
            <LocateFixed className="w-3 h-3" />
            <span>{isAr ? 'الكل' : 'All Areas'}</span>
          </button>
          {zones.map((z) => {
            const m = metricByZone.get(z.id);
            const pct = m
              ? mode === 'pressure'
                ? m.pressurePct
                : mode === 'compliance'
                  ? m.compliancePct
                  : mode === 'non_compliance'
                    ? m.nonCompliancePct
                    : m.pressurePct
              : 0;
            const heat = getHeatColor(pct, mode === 'compliance');
            return (
              <button
                key={z.id}
                type="button"
                onClick={() => flyToZone(z)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-all ${
                  focusedZoneId === z.id
                    ? 'bg-[#0054A6] text-white border-[#0054A6] shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: heat.fill }} />
                <span>{z.code || z.id}</span>
                <span className="font-mono text-[10px] opacity-80">{pct}%</span>
              </button>
            );
          })}
        </div>

        {/* Map / Satellite Toggle */}
        <div className="inline-flex items-center rounded-full bg-slate-200/80 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setBaseStyle('map')}
            className={`px-2.5 py-1 rounded-full cursor-pointer transition-all ${
              baseStyle === 'map' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-500'
            }`}
          >
            {isAr ? 'خريطة' : 'Map'}
          </button>
          <button
            type="button"
            onClick={() => setBaseStyle('satellite')}
            className={`px-2.5 py-1 rounded-full cursor-pointer transition-all inline-flex items-center gap-1 ${
              baseStyle === 'satellite' ? 'bg-[#0F2942] text-white shadow-xs' : 'text-slate-500'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>{isAr ? 'أقمار صناعية' : 'Satellite'}</span>
          </button>
        </div>
      </div>

      {/* Live Map Canvas */}
      <div className="relative h-[470px] w-full">
        <div ref={containerRef} className="w-full h-full" />

        {/* Dynamic Thermal Legend */}
        <div className="absolute bottom-3 start-3 z-[450] px-3 py-2 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-lg border border-slate-200/80 dark:border-slate-700 text-[10.5px] font-bold space-y-1">
          <div className="text-slate-500 uppercase tracking-wide text-[9.5px]">
            {mode === 'pressure'
              ? isAr ? 'شدة الضغط (الإشغال)' : 'Demand Pressure Intensity'
              : mode === 'compliance'
                ? isAr ? 'مستوى الانضباط' : 'Compliance Level'
                : mode === 'non_compliance'
                  ? isAr ? 'كثافة عدم الالتزام' : 'Non-Compliance Intensity'
                  : isAr ? 'حالة المواقف' : 'Live Bay Status'}
          </div>
          <div className="w-40 h-2 rounded-full" style={{
            background:
              mode === 'compliance'
                ? 'linear-gradient(to right, #E11D48, #F59E0B, #10B981)'
                : 'linear-gradient(to right, #10B981, #F59E0B, #E11D48)',
          }} />
          <div className="flex justify-between text-[9.5px] font-mono text-slate-600 dark:text-slate-300">
            <span>{mode === 'compliance' ? 'Low' : '0% Low'}</span>
            <span>50%</span>
            <span>{mode === 'compliance' ? '100% High' : '100% Hot'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
