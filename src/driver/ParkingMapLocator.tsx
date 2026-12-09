import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Car,
  CheckCircle2,
  Crosshair,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Radar,
  Search,
  X,
} from 'lucide-react';
import type { DriverVehicle, ParkingSpace, ParkingZone } from '../types/parkingHub';

export interface LatLng {
  lat: number;
  lng: number;
}

const ABU_DHABI_CENTER: LatLng = { lat: 24.4945, lng: 54.3695 };

export function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistance(meters: number, isAr: boolean): string {
  if (meters < 1000) {
    const rounded = Math.max(20, Math.round(meters / 10) * 10);
    return isAr ? `${rounded} م` : `${rounded} m`;
  }
  const km = (meters / 1000).toFixed(1);
  return isAr ? `${km} كم` : `${km} km`;
}

export function getZoneCoords(zone?: ParkingZone): LatLng {
  if (zone && typeof zone.lat === 'number' && typeof zone.lng === 'number') {
    return { lat: zone.lat, lng: zone.lng };
  }
  switch (zone?.id) {
    case 'PZ_A1':
      return { lat: 24.4968, lng: 54.3562 };
    case 'PZ_B2':
      return { lat: 24.4922, lng: 54.3665 };
    case 'PZ_C3':
      return { lat: 24.4876, lng: 54.3718 };
    case 'PZ_D4':
      return { lat: 24.5015, lng: 54.3842 };
    default:
      return ABU_DHABI_CENTER;
  }
}

function getBayCoords(bay: ParkingSpace, zone: ParkingZone, bayIndex = 0, totalBays = 1): LatLng {
  if (typeof bay.lat === 'number' && typeof bay.lng === 'number') {
    return { lat: bay.lat, lng: bay.lng };
  }
  const center = getZoneCoords(zone);
  // Deterministic dual-aisle spatial layout inside the section footprint (~110m x 75m)
  const cols = Math.max(4, Math.ceil(Math.sqrt(totalBays * 1.5)));
  const row = Math.floor(bayIndex / cols);
  const col = bayIndex % cols;
  const rows = Math.max(1, Math.ceil(totalBays / cols));
  const dLat = (row - (rows - 1) / 2) * 0.00028;
  const dLng = (col - (cols - 1) / 2) * 0.00024;
  return {
    lat: center.lat + dLat,
    lng: center.lng + dLng,
  };
}

function getZonePolygonCoords(zone: ParkingZone): [number, number][] {
  if (zone.polygon && zone.polygon.length >= 3) {
    return zone.polygon.map((p) => [p.lat, p.lng]);
  }
  const c = getZoneCoords(zone);
  const halfLat = 0.00085;
  const halfLng = 0.00125;
  return [
    [c.lat + halfLat, c.lng - halfLng],
    [c.lat + halfLat, c.lng + halfLng],
    [c.lat - halfLat, c.lng + halfLng],
    [c.lat - halfLat, c.lng - halfLng],
  ];
}

function buildYandexTileUrl(isAr: boolean): string {
  const yandexLang = isAr ? 'ar_AE' : 'en_US';
  return `https://core-renderer-tiles.maps.yandex.net/tiles?l=map&x={x}&y={y}&z={z}&scale=2&lang=${yandexLang}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function YandexMiniZoneMap({
  zone,
  isAr,
  className = 'h-28 sm:h-32',
}: {
  zone?: ParkingZone;
  isAr: boolean;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const coords = useMemo(() => getZoneCoords(zone), [zone]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      crs: L.CRS.EPSG3395,
      center: [coords.lat, coords.lng],
      zoom: 15,
      maxZoom: 22,
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      touchZoom: false,
    });

    const tiles = L.tileLayer(buildYandexTileUrl(isAr), {
      minZoom: 2,
      maxNativeZoom: 19,
      maxZoom: 22,
      tileSize: 256,
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: '',
      iconSize: [34, 34],
      iconAnchor: [17, 34],
      html: `<div style="width:34px;height:34px;border-radius:9999px;background:#4A9F72;color:#fff;border:2.5px solid #fff;box-shadow:0 6px 14px rgba(0,0,0,0.22);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;font-family:system-ui,sans-serif;">P</div>`,
    });

    const marker = L.marker([coords.lat, coords.lng], { icon: pinIcon, interactive: false }).addTo(map);

    mapRef.current = map;
    tileRef.current = tiles;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    mapRef.current.setView([coords.lat, coords.lng], 15, { animate: true });
    markerRef.current.setLatLng([coords.lat, coords.lng]);
  }, [coords]);

  useEffect(() => {
    if (tileRef.current) {
      tileRef.current.setUrl(buildYandexTileUrl(isAr));
    }
  }, [isAr]);

  return (
    <div
      className={`relative rounded-[26px] overflow-hidden bg-[#ECEFED] dark:bg-slate-800/80 border border-slate-100 dark:border-slate-800 isolate z-0 ${className}`}
    >
      <div ref={containerRef} className="w-full h-full" />
      <div className="pointer-events-none absolute bottom-0 inset-x-0 px-3 py-1.5 bg-gradient-to-t from-slate-950/75 via-slate-950/35 to-transparent flex items-center justify-between gap-2 z-[450] text-white">
        <span className="text-[11px] font-semibold truncate">
          {zone?.name || 'Abu Dhabi Zone'}
        </span>
        <span className="text-[10px] text-white/80 font-mono shrink-0">
          Yandex Maps
        </span>
      </div>
    </div>
  );
}

export interface ParkingMapLocatorProps {
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  selectedZoneId: string;
  selectedBayId: string;
  activeVehicle?: DriverVehicle;
  isAr: boolean;
  onSelectRecommendation: (zoneId: string, bayId: string) => void;
  onConfirmToBook?: (zoneId: string, bayId: string) => void;
  compact?: boolean;
}

export function ParkingMapLocator({
  zones,
  spaces,
  selectedZoneId,
  selectedBayId,
  activeVehicle,
  isAr,
  onSelectRecommendation,
  onConfirmToBook,
  compact = false,
}: ParkingMapLocatorProps) {
  const [driverPin, setDriverPin] = useState<LatLng>({ lat: 24.4941, lng: 54.3638 });
  const [pinSource, setPinSource] = useState<'gps' | 'tap' | 'preset'>('preset');
  const [locatingGps, setLocatingGps] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [tileOffline, setTileOffline] = useState(false);
  const [showSectionScanLayer, setShowSectionScanLayer] = useState(true);
  const [bayFilter, setBayFilter] = useState<'ALL' | 'FREE' | 'EV' | 'POD'>('ALL');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const tileFailCountRef = useRef(0);
  const lastFitKeyRef = useRef<string>('');

  const rankedZones = useMemo(() => {
    const vehicleCategory = activeVehicle?.category || 'Standard';
    return zones
      .map((zone) => {
        const coords = getZoneCoords(zone);
        const zoneSpaces = spaces.filter((s) => s.zoneId === zone.id);
        const freeSpaces = zoneSpaces.filter((s) => s.status === 'free' && s.type !== 'Restricted');

        const sortedFreeBays = [...freeSpaces].sort((a, b) => {
          const aMatch =
            (vehicleCategory === 'EV' && a.type === 'EV') ||
            (vehicleCategory === 'POD' && a.type === 'POD')
              ? -200
              : 0;
          const bMatch =
            (vehicleCategory === 'EV' && b.type === 'EV') ||
            (vehicleCategory === 'POD' && b.type === 'POD')
              ? -200
              : 0;
          const aIdx = zoneSpaces.indexOf(a);
          const bIdx = zoneSpaces.indexOf(b);
          const aDist = haversineMeters(driverPin, getBayCoords(a, zone, aIdx, zoneSpaces.length)) + aMatch;
          const bDist = haversineMeters(driverPin, getBayCoords(b, zone, bIdx, zoneSpaces.length)) + bMatch;
          return aDist - bDist;
        });

        const distanceMeters = haversineMeters(driverPin, coords);
        return {
          zone,
          coords,
          allSpaces: zoneSpaces,
          totalCount: zoneSpaces.length,
          freeCount: freeSpaces.length,
          evFreeCount: freeSpaces.filter((s) => s.type === 'EV').length,
          podFreeCount: freeSpaces.filter((s) => s.type === 'POD').length,
          bestBay: sortedFreeBays[0] || null,
          freeSpaces: sortedFreeBays,
          distanceMeters,
        };
      })
      .sort((a, b) => {
        if (a.freeCount === 0 && b.freeCount > 0) return 1;
        if (b.freeCount === 0 && a.freeCount > 0) return -1;
        return a.distanceMeters - b.distanceMeters;
      });
  }, [zones, spaces, driverPin, activeVehicle?.category]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return rankedZones.filter(
      (item) =>
        item.zone.name.toLowerCase().includes(q) ||
        item.zone.code.toLowerCase().includes(q) ||
        (item.zone.address || '').toLowerCase().includes(q) ||
        item.zone.category.toLowerCase().includes(q)
    );
  }, [rankedZones, searchQuery]);

  const nearestWithSpace = rankedZones.find((r) => r.freeCount > 0) || rankedZones[0];

  const activeZoneMeta = useMemo(
    () => rankedZones.find((r) => r.zone.id === selectedZoneId) || nearestWithSpace,
    [rankedZones, selectedZoneId, nearestWithSpace]
  );

  const destinationCoords = useMemo(() => {
    if (!activeZoneMeta) return null;
    const total = activeZoneMeta.allSpaces.length || 1;
    if (selectedBayId && selectedBayId !== 'AUTO') {
      const bay = activeZoneMeta.freeSpaces.find((s) => s.id === selectedBayId);
      if (bay) {
        const idx = activeZoneMeta.allSpaces.findIndex((s) => s.id === bay.id);
        return getBayCoords(bay, activeZoneMeta.zone, Math.max(0, idx), total);
      }
    }
    if (activeZoneMeta.bestBay) {
      const idx = activeZoneMeta.allSpaces.findIndex((s) => s.id === activeZoneMeta.bestBay!.id);
      return getBayCoords(activeZoneMeta.bestBay, activeZoneMeta.zone, Math.max(0, idx), total);
    }
    return activeZoneMeta.coords;
  }, [activeZoneMeta, selectedBayId]);

  const applyNearestFromPin = useCallback(
    (nextPin: LatLng, source: 'gps' | 'tap' | 'preset', noticeMsg: string | null) => {
      setDriverPin(nextPin);
      setPinSource(source);
      setLocationNotice(noticeMsg);

      const vehicleCategory = activeVehicle?.category || 'Standard';
      const candidates = zones
        .map((zone) => {
          const coords = getZoneCoords(zone);
          const freeBays = spaces
            .filter((s) => s.zoneId === zone.id && s.status === 'free' && s.type !== 'Restricted')
            .sort((a, b) => {
              const aBonus =
                (vehicleCategory === 'EV' && a.type === 'EV') ||
                (vehicleCategory === 'POD' && a.type === 'POD')
                  ? -200
                  : 0;
              const bBonus =
                (vehicleCategory === 'EV' && b.type === 'EV') ||
                (vehicleCategory === 'POD' && b.type === 'POD')
                  ? -200
                  : 0;
              return (
                haversineMeters(nextPin, getBayCoords(a, zone)) +
                aBonus -
                (haversineMeters(nextPin, getBayCoords(b, zone)) + bBonus)
              );
            });
          return {
            zone,
            freeCount: freeBays.length,
            bestBay: freeBays[0] || null,
            distanceMeters: haversineMeters(nextPin, coords),
          };
        })
        .sort((a, b) => {
          if (a.freeCount === 0 && b.freeCount > 0) return 1;
          if (b.freeCount === 0 && a.freeCount > 0) return -1;
          return a.distanceMeters - b.distanceMeters;
        });

      const winner = candidates[0];
      if (winner) {
        onSelectRecommendation(winner.zone.id, winner.bestBay?.id || 'AUTO');
      }
    },
    [zones, spaces, activeVehicle?.category, onSelectRecommendation]
  );

  const applyNearestRef = useRef(applyNearestFromPin);
  applyNearestRef.current = applyNearestFromPin;

  const isArRef = useRef(isAr);
  isArRef.current = isAr;

  const onSelectRecommendationRef = useRef(onSelectRecommendation);
  onSelectRecommendationRef.current = onSelectRecommendation;

  // Initialize Interactive Yandex Map (EPSG:3395 Elliptical Mercator)
  useEffect(() => {
    if (tileOffline || !mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      crs: L.CRS.EPSG3395,
      center: [ABU_DHABI_CENTER.lat, ABU_DHABI_CENTER.lng],
      zoom: 14,
      maxZoom: 22,
      zoomControl: false,
      attributionControl: false,
    });

    const tiles = L.tileLayer(buildYandexTileUrl(isArRef.current), {
      minZoom: 2,
      maxNativeZoom: 19,
      maxZoom: 22,
      tileSize: 256,
    });

    tiles.on('tileload', () => {
      tileFailCountRef.current = 0;
    });
    tiles.on('tileerror', () => {
      tileFailCountRef.current += 1;
      if (tileFailCountRef.current >= 8) {
        setTileOffline(true);
      }
    });
    tiles.addTo(map);

    const overlayGroup = L.layerGroup().addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const clicked = ev.latlng;
      if (clicked) {
        applyNearestRef.current(
          { lat: clicked.lat, lng: clicked.lng },
          'tap',
          isArRef.current
            ? 'تم تحديث موقعك على خريطة ياندكس واختيار أقرب موقف شاغر.'
            : 'Pin updated on Yandex Maps — matched nearest open parking zone.'
        );
      }
    });

    mapRef.current = map;
    tileLayerRef.current = tiles;
    overlayLayerRef.current = overlayGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
      routeLineRef.current = null;
    };
  }, [tileOffline]);

  // Update Yandex tile language seamlessly when toggling EN/AR
  useEffect(() => {
    if (tileLayerRef.current) {
      tileLayerRef.current.setUrl(buildYandexTileUrl(isAr));
    }
  }, [isAr]);

  // Keep markers & Yandex driving route polyline synchronized
  useEffect(() => {
    const map = mapRef.current;
    const overlay = overlayLayerRef.current;
    if (!map || !overlay) return;

    overlay.clearLayers();
    if (routeLineRef.current) {
      routeLineRef.current.remove();
      routeLineRef.current = null;
    }

    // 1. Driver Location Marker
    const pinLabel = pinSource === 'gps' ? (isAr ? 'موقعي' : 'You') : isAr ? 'موقعك' : 'Your Pin';
    const driverIcon = L.divIcon({
      className: '',
      iconSize: [70, 44],
      iconAnchor: [35, 36],
      html: `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:none;">
        <div style="padding:2px 8px;border-radius:8px;background:#0F172A;color:#fff;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.2);white-space:nowrap;margin-bottom:4px;">${escapeHtml(
          pinLabel
        )}</div>
        <div style="width:16px;height:16px;border-radius:9999px;background:#4A9F72;border:2.5px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.28);"></div>
      </div>`,
    });
    L.marker([driverPin.lat, driverPin.lng], { icon: driverIcon, zIndexOffset: 200 }).addTo(overlay);

    // 1.5 Parking Section Polygons + LiDAR / Camera Scan Coverage Ring
    if (showSectionScanLayer) {
      rankedZones.forEach((item) => {
        const isSelected = activeZoneMeta?.zone.id === item.zone.id;
        const polyCoords = getZonePolygonCoords(item.zone);
        const sectionColor = isSelected ? '#4A9F72' : item.freeCount > 0 ? '#0EA5E9' : '#E11D48';

        const poly = L.polygon(polyCoords, {
          color: sectionColor,
          weight: isSelected ? 2.5 : 1.5,
          dashArray: isSelected ? undefined : '5 5',
          fillColor: sectionColor,
          fillOpacity: isSelected ? 0.16 : 0.06,
        }).addTo(overlay);

        poly.on('click', () => {
          onSelectRecommendationRef.current(item.zone.id, item.bestBay?.id || 'AUTO');
        });

        // Active section LiDAR / Camera Coverage Perimeter Ring
        if (isSelected) {
          L.circle([item.coords.lat, item.coords.lng], {
            radius: 175,
            color: '#0EA5E9',
            weight: 1.5,
            dashArray: '6 6',
            fillColor: '#0EA5E9',
            fillOpacity: 0.05,
            interactive: false,
          }).addTo(overlay);
        }
      });

      // Individual bay slot markers & live RMS vehicleBbox footprints inside focused section
      if (activeZoneMeta && activeZoneMeta.allSpaces.length > 0) {
        const total = activeZoneMeta.allSpaces.length;
        activeZoneMeta.allSpaces.forEach((bay, idx) => {
          if (bayFilter === 'FREE' && (bay.status !== 'free' || bay.type === 'Restricted')) return;
          if (bayFilter === 'EV' && bay.type !== 'EV') return;
          if (bayFilter === 'POD' && bay.type !== 'POD') return;

          const bayCoords = getBayCoords(bay, activeZoneMeta.zone, idx, total);
          const isChosenBay =
            (selectedBayId && selectedBayId !== 'AUTO' && (bay.id === selectedBayId || bay.code === selectedBayId)) ||
            ((!selectedBayId || selectedBayId === 'AUTO') && activeZoneMeta.bestBay?.id === bay.id);

          let bayColor = '#64748B';
          if (bay.status === 'violation' || bay.type === 'Restricted') bayColor = '#E11D48';
          else if (bay.status === 'free' && bay.type === 'EV') bayColor = '#0284C7';
          else if (bay.status === 'free' && bay.type === 'POD') bayColor = '#6366F1';
          else if (bay.status === 'free') bayColor = '#10B981';

          // Render live 4-corner RMS robot vehicleBbox footprint when detected on an occupied bay
          if (Array.isArray(bay.vehicleBbox) && bay.vehicleBbox.length >= 3 && bay.status !== 'free') {
            const ring: [number, number][] = bay.vehicleBbox.map((pt) => [pt.lat, pt.lng]);
            L.polygon(ring, {
              color: bay.status === 'violation' ? '#E11D48' : '#0EA5E9',
              weight: 2,
              fillColor: bay.status === 'violation' ? '#F43F5E' : '#38BDF8',
              fillOpacity: 0.32,
              interactive: false,
            }).addTo(overlay);
          }

          const dot = L.circleMarker([bayCoords.lat, bayCoords.lng], {
            radius: isChosenBay ? 7.5 : 5,
            color: isChosenBay ? '#0F172A' : '#FFFFFF',
            weight: isChosenBay ? 2.5 : 1.5,
            fillColor: bayColor,
            fillOpacity: 0.95,
          }).addTo(overlay);

          const statusTxt =
            bay.status === 'free'
              ? isAr ? 'متاح' : 'Free'
              : bay.status === 'violation'
                ? isAr ? 'مخالفة' : 'Violation'
                : isAr ? 'مشغول' : 'Occupied';

          dot.bindPopup(
            `<div style="font-family:system-ui,sans-serif;min-width:140px;">
              <div style="font-weight:800;font-size:12px;color:#0F172A;">Bay ${escapeHtml(bay.code)} · ${escapeHtml(
              bay.type
            )}</div>
              <div style="font-size:11px;font-weight:700;color:${bayColor};margin-top:2px;">${escapeHtml(statusTxt)}</div>
              <div style="font-size:10px;color:#64748B;margin-top:2px;">${escapeHtml(
                bay.sourceSystem
              )} (${bay.confidence}% live scan)</div>
            </div>`
          );

          if (bay.status === 'free' && bay.type !== 'Restricted') {
            dot.on('click', () => {
              onSelectRecommendationRef.current(activeZoneMeta.zone.id, bay.id);
            });
          }
        });
      }
    }

    // 2. Parking Zone Flag Markers
    rankedZones.forEach((item) => {
      const isSelected = activeZoneMeta?.zone.id === item.zone.id;
      const hasFree = item.freeCount > 0;
      const bg = isSelected ? '#4A9F72' : hasFree ? '#FFFFFF' : '#E11D48';
      const fg = isSelected || !hasFree ? '#FFFFFF' : '#0F172A';
      const badgeBg = isSelected ? '#FFFFFF' : hasFree ? '#4A9F72' : '#FFFFFF';
      const badgeFg = isSelected ? '#4A9F72' : hasFree ? '#FFFFFF' : '#E11D48';
      const subFg = isSelected ? '#ECFDF5' : hasFree ? '#4A9F72' : '#FFE4E6';
      const freeWord = isAr ? 'شاغر' : 'free';

      const zoneIcon = L.divIcon({
        className: '',
        iconSize: [110, 38],
        iconAnchor: [55, 19],
        html: `<div style="display:inline-flex;align-items:center;gap:7px;padding:5px 10px;border-radius:12px;background:${bg};color:${fg};border:1.5px solid ${
          isSelected ? '#FFFFFF' : hasFree ? '#E2E8F0' : '#F43F5E'
        };box-shadow:0 8px 18px rgba(15,23,42,0.16);white-space:nowrap;cursor:pointer;transform:${
          isSelected ? 'scale(1.06)' : 'scale(1)'
        };">
          <div style="width:20px;height:20px;border-radius:6px;background:${badgeBg};color:${badgeFg};font-weight:900;font-size:11px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">P</div>
          <div style="display:flex;flex-direction:column;line-height:1.15;text-align:start;">
            <span style="font-family:monospace;font-size:11px;font-weight:800;">${escapeHtml(item.zone.code)}</span>
            <span style="font-size:10px;font-weight:700;color:${subFg};">${item.freeCount} ${escapeHtml(
        freeWord
      )}</span>
          </div>
        </div>`,
      });

      const marker = L.marker([item.coords.lat, item.coords.lng], {
        icon: zoneIcon,
        zIndexOffset: isSelected ? 150 : 50,
      }).addTo(overlay);

      marker.bindPopup(
        `<div style="min-width:170px;font-family:system-ui,sans-serif;">
          <div style="font-weight:700;font-size:12px;color:#0F172A;">${escapeHtml(item.zone.name)} (${escapeHtml(
          item.zone.code
        )})</div>
          <div style="font-size:11px;color:#64748B;margin-top:2px;">${escapeHtml(
            item.zone.address || item.zone.category
          )}</div>
          <div style="font-size:11px;font-weight:700;color:#4A9F72;margin-top:4px;">${item.freeCount}/${
          item.totalCount
        } ${isAr ? 'مواقف شاغرة' : 'free bays available'}</div>
          <div style="font-size:11px;font-family:monospace;color:#475569;margin-top:2px;">${
            item.zone.tariffPeakAed
          } AED/hr · ${escapeHtml(formatDistance(item.distanceMeters, isAr))}</div>
        </div>`
      );

      marker.on('click', () => {
        onSelectRecommendationRef.current(item.zone.id, item.bestBay?.id || 'AUTO');
      });
    });

    // 3. Recommended Bay Pin + Route Polyline
    const activeBayObj =
      (selectedBayId && selectedBayId !== 'AUTO'
        ? activeZoneMeta?.allSpaces.find((s) => s.id === selectedBayId || s.code === selectedBayId)
        : undefined) || activeZoneMeta?.bestBay;

    const bayLabelCode =
      activeBayObj?.code || activeZoneMeta?.zone.code || '';

    if (activeZoneMeta && activeBayObj) {
      const bayIdx = Math.max(0, activeZoneMeta.allSpaces.findIndex((s) => s.id === activeBayObj.id));
      const bayPos = getBayCoords(activeBayObj, activeZoneMeta.zone, bayIdx, activeZoneMeta.allSpaces.length || 1);
      const bayIcon = L.divIcon({
        className: '',
        iconSize: [86, 26],
        iconAnchor: [43, 13],
        html: `<div style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:8px;background:#0F172A;color:#fff;font-family:monospace;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.22);white-space:nowrap;">Bay ${escapeHtml(
          bayLabelCode
        )}</div>`,
      });
      L.marker([bayPos.lat, bayPos.lng], { icon: bayIcon, zIndexOffset: 120 })
        .on('click', () =>
          onSelectRecommendationRef.current(activeZoneMeta.zone.id, activeBayObj.id)
        )
        .addTo(overlay);
    }

    if (destinationCoords) {
      const line = L.polyline(
        [
          [driverPin.lat, driverPin.lng],
          [destinationCoords.lat, destinationCoords.lng],
        ],
        {
          color: '#4A9F72',
          weight: 4.5,
          opacity: 0.92,
          dashArray: '8 6',
        }
      ).addTo(map);
      routeLineRef.current = line;

      // Only fit viewport when user switches zone or updates pin (never snap user back during manual zoom or SSE refresh)
      const fitKey = `${activeZoneMeta?.zone.id || ''}|${driverPin.lat.toFixed(4)},${driverPin.lng.toFixed(4)}`;
      if (lastFitKeyRef.current !== fitKey) {
        lastFitKeyRef.current = fitKey;
        const bounds = L.latLngBounds([
          [driverPin.lat, driverPin.lng],
          [destinationCoords.lat, destinationCoords.lng],
        ]);
        map.fitBounds(bounds, { padding: [54, 54], maxZoom: 16, animate: true });
      }
    }
  }, [rankedZones, activeZoneMeta, selectedBayId, driverPin, pinSource, destinationCoords, isAr, showSectionScanLayer, bayFilter]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      applyNearestFromPin(
        { lat: 24.4962, lng: 54.3578 },
        'preset',
        isAr
          ? 'تم تحديد موقعك التقريبي في أبوظبي — انقر على خريطة ياندكس لتعديل الموقع.'
          : 'Positioned in Abu Dhabi downtown — tap anywhere on Yandex Maps to adjust.'
      );
      return;
    }

    setLocatingGps(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const gpsCoord = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const distFromServiceArea = haversineMeters(gpsCoord, ABU_DHABI_CENTER);
        if (distFromServiceArea <= 85_000) {
          applyNearestFromPin(
            gpsCoord,
            'gps',
            isAr
              ? 'تم تحديد موقعك الفعلي على خريطة ياندكس واختيار أقرب منطقة وموقف.'
              : 'Live GPS locked on Yandex Maps — matched nearest open zone.'
          );
        } else {
          applyNearestFromPin(
            { lat: 24.4952, lng: 54.3614 },
            'preset',
            isAr
              ? 'تم ضبط الموقع على وسط أبوظبي — انقر على الخريطة لاختيار وجهتك.'
              : 'Positioned in central Abu Dhabi sector — tap Yandex map to choose destination.'
          );
        }
      },
      () => {
        setLocatingGps(false);
        applyNearestFromPin(
          { lat: 24.4952, lng: 54.3614 },
          'preset',
          isAr
            ? 'انقر مباشرة على الخريطة أو ابحث عن وجهتك أعلاه.'
            : 'Tap anywhere on the Yandex map or search a destination above.'
        );
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const resolvedSelectedBay =
    selectedBayId && selectedBayId !== 'AUTO'
      ? activeZoneMeta?.allSpaces.find((s) => s.id === selectedBayId || s.code === selectedBayId)
      : undefined;

  const recommendedBayCode =
    resolvedSelectedBay?.code || activeZoneMeta?.bestBay?.code || activeZoneMeta?.zone.code || '';

  const recommendedBayId =
    resolvedSelectedBay?.id || activeZoneMeta?.bestBay?.id || 'AUTO';

  return (
    <div className="space-y-3">
      {/* Yandex Maps Viewport Container */}
      <div className="relative rounded-[28px] overflow-hidden border border-slate-200/70 dark:border-slate-800 bg-[#EEF3F0] dark:bg-slate-900 shadow-xs isolate z-0">
        {/* Top Floating Search Destination Bar */}
        <div className="absolute top-3.5 inset-x-3.5 z-[500] space-y-1.5">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isAr ? 'ابحث عن الوجهة على خريطة ياندكس...' : 'Enter destination on Yandex Maps'}
              className="w-full h-11 ps-11 pe-11 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-white/80 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white shadow-md focus:outline-none focus:ring-2 focus:ring-[#4A9F72]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Clear destination"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={locatingGps}
                className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-[#4A9F72] cursor-pointer"
                aria-label={isAr ? 'أقرب موقف' : 'Find nearest parking'}
              >
                <MapPin className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Live Search Suggestions Dropdown */}
          {searchMatches.length > 0 && (
            <div className="rounded-2xl bg-white/98 dark:bg-slate-900/98 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {searchMatches.map((item) => (
                <button
                  key={item.zone.id}
                  type="button"
                  onClick={() => {
                    onSelectRecommendation(item.zone.id, item.bestBay?.id || 'AUTO');
                    setSearchQuery('');
                    if (mapRef.current) {
                      mapRef.current.setView([item.coords.lat, item.coords.lng], 15, { animate: true });
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-start flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {item.zone.name} ({item.zone.code})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{item.zone.address}</div>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-[#4A9F72] shrink-0">
                    {item.freeCount} {isAr ? 'شاغر' : 'free'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Yandex Map Canvas */}
        {!tileOffline ? (
          <div className={`w-full ${compact ? 'h-[320px] sm:h-[360px]' : 'h-[360px] sm:h-[400px]'} relative`}>
            <div ref={mapContainerRef} className="w-full h-full z-0" />

            {/* Interactive Bay Filter Strip & Sections Toggle */}
            <div className="absolute top-16 inset-x-3.5 z-[450] flex items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto inline-flex items-center gap-1 p-0.5 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-700 shadow-xs">
                {(
                  [
                    { id: 'ALL', label: isAr ? 'الكل' : 'All' },
                    { id: 'FREE', label: isAr ? 'شاغر' : 'Free' },
                    { id: 'EV', label: 'EV' },
                    { id: 'POD', label: 'POD' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setBayFilter(item.id)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      bayFilter === item.id
                        ? 'bg-[#4A9F72] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowSectionScanLayer((v) => !v)}
                className={`pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] font-bold shadow-xs border transition-colors cursor-pointer whitespace-nowrap ${
                  showSectionScanLayer
                    ? 'bg-slate-900/90 text-emerald-300 border-emerald-500/40'
                    : 'bg-white/95 dark:bg-slate-900/95 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700'
                }`}
              >
                <Radar className="w-3 h-3 shrink-0" />
                <span>{isAr ? 'مسح الروبوت' : 'RMS Bays'}</span>
              </button>
            </div>

            {/* Bottom-Left Floating "My car" Tag */}
            {activeVehicle && (
              <div className="absolute bottom-3.5 start-3.5 z-[450] px-2.5 py-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/70 dark:border-slate-700 shadow-md flex items-center gap-2.5 text-xs">
                <div className="w-8 h-8 rounded-xl bg-[#4A9F72] text-white flex items-center justify-center shrink-0">
                  <Car className="w-4 h-4" />
                </div>
                <div className="leading-tight pe-1">
                  <div className="text-[10px] text-slate-400">{isAr ? 'مركبتي' : 'My car'}</div>
                  <div className="font-mono font-bold text-[11px] text-slate-900 dark:text-white">
                    {activeVehicle.plate}
                  </div>
                </div>
              </div>
            )}

            {/* Bottom-Right Floating Zoom (+/-) & Locate-Me Stack */}
            <div className="absolute bottom-3.5 end-3.5 z-[450] flex flex-col gap-1.5">
              <div className="rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/70 dark:border-slate-700 shadow-md overflow-hidden flex flex-col divide-y divide-slate-200/70 dark:divide-slate-700">
                <button
                  type="button"
                  onClick={() => mapRef.current?.zoomIn(1)}
                  aria-label={isAr ? 'تكبير الخريطة' : 'Zoom in'}
                  className="h-10 w-10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-[#EAF5EF] dark:hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => mapRef.current?.zoomOut(1)}
                  aria-label={isAr ? 'تصغير الخريطة' : 'Zoom out'}
                  className="h-10 w-10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-[#EAF5EF] dark:hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                disabled={locatingGps}
                onClick={handleUseCurrentLocation}
                title={isAr ? 'تحديد موقعي الحالي' : 'Use Current Location'}
                aria-label={isAr ? 'تحديد موقعي الحالي' : 'Use Current Location'}
                className="h-11 w-11 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/70 dark:border-slate-700 text-[#4A9F72] shadow-md flex items-center justify-center cursor-pointer hover:bg-[#EAF5EF] dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                <Crosshair className={`w-5 h-5 ${locatingGps ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        ) : (
          /* Offline Schematic District Fallback if Yandex tiles are unreachable */
          <div className="pt-16 pb-4 px-4 bg-[#EEF3F0] dark:bg-slate-800/50 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#4A9F72]" />
                {isAr ? 'خريطة المناطق الذكية' : 'Smart Parking District Map'}
              </span>
              {activeVehicle && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  <span className="w-5 h-5 rounded-md bg-[#4A9F72] text-white inline-flex items-center justify-center">
                    <Car className="w-3 h-3" />
                  </span>
                  {activeVehicle.plate}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {rankedZones.map((item) => {
                const isSelected = activeZoneMeta?.zone.id === item.zone.id;
                const hasFree = item.freeCount > 0;
                return (
                  <button
                    key={item.zone.id}
                    type="button"
                    onClick={() => onSelectRecommendation(item.zone.id, item.bestBay?.id || 'AUTO')}
                    className={`p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#4A9F72] text-white border-[#4A9F72] shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold">{item.zone.code}</span>
                      <span
                        className={`text-[11px] font-mono font-bold ${
                          isSelected ? 'text-emerald-50' : hasFree ? 'text-[#4A9F72]' : 'text-rose-600'
                        }`}
                      >
                        {item.freeCount} {isAr ? 'شاغر' : 'free'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold truncate mt-1">{item.zone.name}</div>
                    <div className={`text-[10px] mt-0.5 font-mono ${isSelected ? 'text-emerald-100' : 'text-slate-400'}`}>
                      {formatDistance(item.distanceMeters, isAr)} · {item.zone.tariffPeakAed} AED/hr
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {locationNotice && (
        <div className="text-xs text-[#3B8B61] dark:text-emerald-400 px-1 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{locationNotice}</span>
        </div>
      )}

      {/* Selected Zone & Nearest Free Bay Action Strip */}
      {activeZoneMeta && (
        <div className="rounded-3xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-semibold text-[#4A9F72] dark:text-emerald-400">
                {activeZoneMeta.zone.id === nearestWithSpace?.zone.id
                  ? isAr ? 'الأقرب لك' : 'Nearest Available'
                  : isAr ? 'المحدد على الخريطة' : 'Selected Zone'}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {formatDistance(activeZoneMeta.distanceMeters, isAr)} ·{' '}
                {Math.max(1, Math.round(activeZoneMeta.distanceMeters / 450))}{' '}
                {isAr ? 'دقيقة' : 'min'}
              </span>
            </div>

            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {activeZoneMeta.zone.name} ·{' '}
              {activeZoneMeta.freeCount > 0
                ? isAr
                  ? `الموقف ${recommendedBayCode}`
                  : `Bay ${recommendedBayCode}`
                : isAr
                  ? 'ممتلئ'
                  : 'Zone Full'}
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {activeZoneMeta.freeCount}/{activeZoneMeta.totalCount}{' '}
              {isAr ? 'مواقف متاحة' : 'free bays'} · {activeZoneMeta.zone.tariffPeakAed} AED/hr
            </div>
          </div>

          {onConfirmToBook && activeZoneMeta.freeCount > 0 && (
            <button
              type="button"
              onClick={() =>
                onConfirmToBook(activeZoneMeta.zone.id, recommendedBayId)
              }
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#4A9F72] hover:bg-[#3B8B61] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-xs transition-colors"
            >
              <Navigation className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? `احجز ${recommendedBayCode}` : `Book ${recommendedBayCode}`}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
