import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Heart,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { DriverVehicle, ParkingSpace, ParkingZone } from '../types/parkingHub';
import { syncTimeZoneFromLocation } from '../utils/timezone';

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

function buildGoogleTileUrl(isAr: boolean): string {
  const googleLang = isAr ? 'ar' : 'en';
  return `https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=${googleLang}&scale=2`;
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
      crs: L.CRS.EPSG3857,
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

    const tiles = L.tileLayer(buildGoogleTileUrl(isAr), {
      subdomains: ['0', '1', '2', '3'],
      minZoom: 2,
      maxNativeZoom: 20,
      maxZoom: 22,
      tileSize: 256,
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: '',
      iconSize: [34, 34],
      iconAnchor: [17, 34],
      html: `<div style="width:34px;height:34px;border-radius:11px;background:linear-gradient(145deg,#0EA5E9,#0054A6);color:#fff;border:2.5px solid #fff;box-shadow:0 6px 16px rgba(0,84,166,0.35);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:15px;font-family:system-ui,sans-serif;">P</div>`,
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
      tileRef.current.setUrl(buildGoogleTileUrl(isAr));
    }
  }, [isAr]);

  return (
    <div
      className={`relative rounded-[26px] overflow-hidden bg-[#ECEFED] dark:bg-slate-800/80 border border-slate-100 dark:border-slate-800 isolate z-0 ${className}`}
    >
      <div key="gmaps-epsg3857-mini" ref={containerRef} className="w-full h-full" />
      <div className="pointer-events-none absolute bottom-0 inset-x-0 px-3 py-1.5 bg-gradient-to-t from-slate-950/75 via-slate-950/35 to-transparent flex items-center justify-between gap-2 z-[450] text-white">
        <span className="text-[11px] font-semibold truncate">
          {zone?.name || 'Abu Dhabi Zone'}
        </span>
        <span className="text-[10px] text-white/80 font-mono shrink-0">
          Google Maps
        </span>
      </div>
    </div>
  );
}

export interface ParkingMapLocatorProps {
  zones: ParkingZone[];
  allZones?: ParkingZone[];
  parkingAreas?: Array<{ id: string; code: string; name: string; nameAr?: string }>;
  favoriteAreaIds?: string[];
  favoriteZoneIds?: string[];
  onToggleFavoriteArea?: (areaId: string) => void;
  onToggleFavoriteZone?: (zoneId: string) => void;
  onSelectArea?: (areaId: string) => void;
  spaces: ParkingSpace[];
  selectedZoneId: string;
  selectedBayId: string;
  activeVehicle?: DriverVehicle;
  isAr: boolean;
  onSelectRecommendation: (zoneId: string, bayId: string) => void;
  onConfirmToBook?: (zoneId: string, bayId: string) => void;
  compact?: boolean;
  collapsible?: boolean;
  showBookingBar?: boolean;
  onClearSelection?: () => void;
}

export function ParkingMapLocator({
  zones,
  allZones,
  parkingAreas = [],
  favoriteAreaIds = [],
  favoriteZoneIds = [],
  onToggleFavoriteArea,
  onToggleFavoriteZone,
  onSelectArea,
  spaces,
  selectedZoneId,
  selectedBayId,
  activeVehicle,
  isAr,
  onSelectRecommendation,
  onConfirmToBook,
  compact = false,
  collapsible = false,
  showBookingBar = true,
  onClearSelection,
}: ParkingMapLocatorProps) {
  const [mapMode, setMapMode] = useState<'compact' | 'expanded' | 'collapsed'>('compact');
  const [driverPin, setDriverPin] = useState<LatLng>({ lat: 24.4941, lng: 54.3638 });
  const [pinSource, setPinSource] = useState<'gps' | 'tap' | 'preset'>('preset');
  const [locatingGps, setLocatingGps] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [tileOffline, setTileOffline] = useState(false);
  const [showSectionScanLayer] = useState(true);
  const [bayFilter] = useState<'ALL' | 'FREE' | 'EV' | 'POD'>('ALL');
  const [focusedAreaZoneId, setFocusedAreaZoneId] = useState<string | null>(null);
  const [clickedPinZoneId, setClickedPinZoneId] = useState<string | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!searchOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [searchOpen]);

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

  const searchPoolZones = useMemo(() => {
    const src = allZones && allZones.length > 0 ? allZones : zones;
    return src.map((zone) => {
      const coords = getZoneCoords(zone);
      const zoneSpaces = spaces.filter((s) => s.zoneId === zone.id);
      const freeSpaces = zoneSpaces.filter((s) => s.status === 'free' && s.type !== 'Restricted');
      return {
        zone,
        coords,
        totalCount: zoneSpaces.length,
        freeCount: freeSpaces.length,
        evFreeCount: freeSpaces.filter((s) => s.type === 'EV').length,
        podFreeCount: freeSpaces.filter((s) => s.type === 'POD').length,
        bestBay: freeSpaces[0] || null,
        distanceMeters: haversineMeters(driverPin, coords),
      };
    });
  }, [allZones, zones, spaces, driverPin]);

  const enrichedAreas = useMemo(() => {
    const areaMap = new Map<
      string,
      {
        id: string;
        code: string;
        name: string;
        nameAr?: string;
        zoneCount: number;
        freeCount: number;
        totalCount: number;
        evFreeCount: number;
        podFreeCount: number;
        minRate: number;
        isFav: boolean;
        firstZone: (typeof searchPoolZones)[number] | undefined;
        nearestMeters: number;
      }
    >();
    const seedAreas =
      parkingAreas.length > 0
        ? parkingAreas
        : Array.from(
            new Map(
              searchPoolZones.map((item) => {
                const aid = item.zone.areaId || 'PA-01';
                return [
                  aid,
                  { id: aid, code: aid, name: item.zone.areaName || aid, nameAr: item.zone.areaName || aid },
                ];
              })
            ).values()
          );
    for (const a of seedAreas) {
      const matching = searchPoolZones.filter((z) => (z.zone.areaId || 'PA-01') === a.id);
      if (matching.length === 0) continue;
      const freeCount = matching.reduce((acc, m) => acc + m.freeCount, 0);
      const totalCount = matching.reduce((acc, m) => acc + m.totalCount, 0);
      const evFreeCount = matching.reduce((acc, m) => acc + m.evFreeCount, 0);
      const podFreeCount = matching.reduce((acc, m) => acc + m.podFreeCount, 0);
      const minRate = Math.min(...matching.map((m) => m.zone.tariffPeakAed));
      const sorted = [...matching].sort((x, y) => x.distanceMeters - y.distanceMeters);
      areaMap.set(a.id, {
        ...a,
        zoneCount: matching.length,
        freeCount,
        totalCount,
        evFreeCount,
        podFreeCount,
        minRate: Number.isFinite(minRate) ? minRate : 0,
        isFav: favoriteAreaIds.includes(a.id),
        firstZone: sorted.find((m) => m.freeCount > 0) || sorted[0],
        nearestMeters: sorted[0]?.distanceMeters ?? 0,
      });
    }
    return Array.from(areaMap.values()).sort((a, b) => {
      if (a.isFav !== b.isFav) return a.isFav ? -1 : 1;
      if ((a.freeCount > 0) !== (b.freeCount > 0)) return a.freeCount > 0 ? -1 : 1;
      return a.nearestMeters - b.nearestMeters;
    });
  }, [parkingAreas, searchPoolZones, favoriteAreaIds]);

  const smartSearchResults = useMemo(() => {
    const raw = searchQuery.trim().toLowerCase();
    const tokens = raw.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      return {
        areas: enrichedAreas,
        zones: searchPoolZones
          .filter((z) => favoriteZoneIds.includes(z.zone.id))
          .slice(0, 4),
      };
    }
    const matchesAll = (haystack: string) => tokens.every((tok) => haystack.includes(tok));
    const areas = enrichedAreas
      .filter((a) => matchesAll(`${a.name} ${a.nameAr || ''} ${a.code} ${a.evFreeCount > 0 ? 'ev' : ''} ${a.podFreeCount > 0 ? 'pod' : ''}`.toLowerCase()))
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(raw) || (a.nameAr || '').toLowerCase().startsWith(raw) ? 1 : 0;
        const bStarts = b.name.toLowerCase().startsWith(raw) || (b.nameAr || '').toLowerCase().startsWith(raw) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
        if (a.isFav !== b.isFav) return a.isFav ? -1 : 1;
        return b.freeCount - a.freeCount;
      });
    const matchedZones = searchPoolZones
      .filter((item) => {
        const hay = `${item.zone.name} ${item.zone.code} ${item.zone.address || ''} ${item.zone.category} ${item.zone.areaName || ''} ${item.zone.areaId || ''} ${item.evFreeCount > 0 ? 'ev' : ''} ${item.podFreeCount > 0 ? 'pod' : ''}`.toLowerCase();
        return matchesAll(hay);
      })
      .sort((a, b) => {
        const aFav = favoriteZoneIds.includes(a.zone.id) ? 1 : 0;
        const bFav = favoriteZoneIds.includes(b.zone.id) ? 1 : 0;
        if (aFav !== bFav) return bFav - aFav;
        if ((a.freeCount > 0) !== (b.freeCount > 0)) return a.freeCount > 0 ? -1 : 1;
        return a.distanceMeters - b.distanceMeters;
      });
    return { areas, zones: matchedZones.slice(0, 6) };
  }, [searchQuery, enrichedAreas, searchPoolZones, favoriteZoneIds]);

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

  const showBookingBarRef = useRef(showBookingBar);
  showBookingBarRef.current = showBookingBar;

  const onSelectRecommendationRef = useRef(onSelectRecommendation);
  onSelectRecommendationRef.current = onSelectRecommendation;

  // Initialize Interactive Google Map (EPSG:3857 Web Mercator)
  useEffect(() => {
    if (mapMode === 'collapsed' || tileOffline || !mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      crs: L.CRS.EPSG3857,
      center: [ABU_DHABI_CENTER.lat, ABU_DHABI_CENTER.lng],
      zoom: 14,
      maxZoom: 22,
      zoomControl: false,
      attributionControl: false,
    });

    const tiles = L.tileLayer(buildGoogleTileUrl(isArRef.current), {
      subdomains: ['0', '1', '2', '3'],
      minZoom: 2,
      maxNativeZoom: 20,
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
      if (clicked && showBookingBarRef.current) {
        applyNearestRef.current(
          { lat: clicked.lat, lng: clicked.lng },
          'tap',
          isArRef.current
            ? 'تم تحديث موقعك على خرائط جوجل واختيار أقرب موقف شاغر.'
            : 'Pin updated on Google Maps — matched nearest open parking zone.'
        );
      }
    });

    mapRef.current = map;
    tileLayerRef.current = tiles;
    overlayLayerRef.current = overlayGroup;
    lastFitKeyRef.current = '';

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
      routeLineRef.current = null;
      lastFitKeyRef.current = '';
    };
  }, [tileOffline, mapMode]);

  // Refit tiles smoothly whenever map toggles between compact & expanded height
  useEffect(() => {
    if (mapMode === 'collapsed' || !mapRef.current) return;
    const timer = window.setTimeout(() => {
      mapRef.current?.invalidateSize({ animate: true });
    }, 240);
    return () => window.clearTimeout(timer);
  }, [mapMode]);

  // Clear highlight pins when selection is hidden
  useEffect(() => {
    if (!showBookingBar) {
      setClickedPinZoneId(null);
      setFocusedAreaZoneId(null);
    }
  }, [showBookingBar]);

  // Update Google Maps tile language seamlessly when toggling EN/AR
  useEffect(() => {
    if (tileLayerRef.current) {
      tileLayerRef.current.setUrl(buildGoogleTileUrl(isAr));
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

    // Determine Single-Area Full-View vs Multi-Area Overview (P Sign Flags Only)
    const isSingleArea = rankedZones.length === 1;
    const effectiveFocusedId = isSingleArea
      ? rankedZones[0]?.zone.id || null
      : focusedAreaZoneId && rankedZones.some((r) => r.zone.id === focusedAreaZoneId)
        ? focusedAreaZoneId
        : null;
    const isMultiAreaOverview = rankedZones.length > 1 && !effectiveFocusedId;
    const focusedItem = effectiveFocusedId
      ? rankedZones.find((r) => r.zone.id === effectiveFocusedId) || activeZoneMeta
      : null;

    const getAreaBounds = (item: (typeof rankedZones)[number]): L.LatLngBounds => {
      const pts: [number, number][] = [];
      for (const p of getZonePolygonCoords(item.zone)) pts.push(p);
      const parkable = item.allSpaces.filter((s) => s.type !== 'Restricted');
      parkable.forEach((sp, idx) => {
        const c = getBayCoords(sp, item.zone, idx, parkable.length || 1);
        pts.push([c.lat, c.lng]);
      });
      if (pts.length === 0) pts.push([item.coords.lat, item.coords.lng]);
      return L.latLngBounds(pts);
    };

    // Only show Driver GPS Pin if user explicitly requested GPS or tapped map
    if (pinSource === 'gps') {
      const pinLabel = isAr ? 'موقعي' : 'You';
      const driverIcon = L.divIcon({
        className: '',
        iconSize: [70, 44],
        iconAnchor: [35, 36],
        html: `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:none;">
          <div style="padding:2px 8px;border-radius:8px;background:#0F172A;color:#fff;font-size:10px;font-weight:700;border:1.5px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.2);white-space:nowrap;margin-bottom:4px;">${escapeHtml(
            pinLabel
          )}</div>
          <div style="width:16px;height:16px;border-radius:9999px;background:#0054A6;border:2.5px solid #fff;box-shadow:0 4px 10px rgba(0,84,166,0.35);"></div>
        </div>`,
      });
      L.marker([driverPin.lat, driverPin.lng], { icon: driverIcon, zIndexOffset: 200 }).addTo(overlay);
    }

    // CLEAN CUSTOMER MAP: Show ONLY crisp Blue Parking Sign ("P") pins at each parking area location.
    // Clicking any "P" sign highlights the area and lets the customer press "Parking" directly.
    rankedZones.forEach((item) => {
      const hasFree = item.freeCount > 0;
      const isSelectedPin = clickedPinZoneId === item.zone.id || focusedAreaZoneId === item.zone.id;
      const signBg = hasFree ? 'linear-gradient(145deg,#0EA5E9 0%,#0054A6 65%,#0B2239 100%)' : 'linear-gradient(145deg,#FB7185,#E11D48)';
      const stickColor = hasFree ? '#0054A6' : '#E11D48';

      const pSignIcon = L.divIcon({
        className: '',
        iconSize: [44, 58],
        iconAnchor: [22, 54],
        html: `<div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;transform:${isSelectedPin ? 'scale(1.12)' : 'scale(1)'};transition:transform 0.2s ease;">
          <div style="width:38px;height:38px;border-radius:13px;background:${signBg};color:#FFFFFF;font-weight:900;font-size:19px;display:flex;align-items:center;justify-content:center;border:2.5px solid #FFFFFF;box-shadow:0 8px 20px rgba(0,84,166,${isSelectedPin ? '0.52' : '0.32'});font-family:'Plus Jakarta Sans',system-ui,sans-serif;">P</div>
          <div style="width:3.5px;height:12px;background:${stickColor};border-radius:0 0 3px 3px;box-shadow:0 0 0 1px rgba(255,255,255,0.85);"></div>
          <div style="width:11px;height:4.5px;border-radius:9999px;background:rgba(11,34,57,0.32);"></div>
        </div>`,
      });

      const signMarker = L.marker([item.coords.lat, item.coords.lng], {
        icon: pSignIcon,
        zIndexOffset: isSelectedPin ? 260 : 180,
      }).addTo(overlay);

      signMarker.on('click', () => {
        setClickedPinZoneId(item.zone.id);
        setFocusedAreaZoneId(item.zone.id);
        onSelectRecommendationRef.current(item.zone.id, item.bestBay?.id || 'AUTO');
        map.flyTo([item.coords.lat, item.coords.lng], Math.max(map.getZoom(), 17), { duration: 0.55 });
      });
    });

    const fitKey = `P_SIGNS|${rankedZones.map((r) => r.zone.id).join(',')}`;
    if (lastFitKeyRef.current !== fitKey && rankedZones.length > 0) {
      lastFitKeyRef.current = fitKey;
      if (rankedZones.length === 1) {
        map.setView([rankedZones[0].coords.lat, rankedZones[0].coords.lng], 16, { animate: true });
      } else {
        const allBounds = L.latLngBounds(rankedZones.map((r) => [r.coords.lat, r.coords.lng] as [number, number]));
        map.fitBounds(allBounds, { padding: [52, 52], maxZoom: 15, animate: true });
      }
    }
  }, [rankedZones, activeZoneMeta, selectedBayId, driverPin, pinSource, destinationCoords, isAr, showSectionScanLayer, bayFilter, focusedAreaZoneId, clickedPinZoneId]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      applyNearestFromPin(
        { lat: 24.4962, lng: 54.3578 },
        'preset',
        isAr
          ? 'تم تحديد موقعك التقريبي في أبوظبي — انقر على خرائط جوجل لتعديل الموقع.'
          : 'Positioned in Abu Dhabi downtown — tap anywhere on Google Maps to adjust.'
      );
      return;
    }

    setLocatingGps(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const gpsCoord = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        syncTimeZoneFromLocation(gpsCoord.lat, gpsCoord.lng);
        const distFromServiceArea = haversineMeters(gpsCoord, ABU_DHABI_CENTER);
        if (distFromServiceArea <= 85_000) {
          applyNearestFromPin(
            gpsCoord,
            'gps',
            isAr
              ? 'تم تحديد موقعك الفعلي على خرائط جوجل واختيار أقرب منطقة وموقف.'
              : 'Live GPS locked on Google Maps — matched nearest open zone.'
          );
        } else {
          applyNearestFromPin(
            { lat: 24.4952, lng: 54.3614 },
            'preset',
            isAr
              ? 'تم ضبط الموقع على وسط أبوظبي — انقر على الخريطة لاختيار وجهتك.'
              : 'Positioned in central Abu Dhabi sector — tap Google Maps to choose destination.'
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
            : 'Tap anywhere on Google Maps or search a destination above.'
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

  const totalFreeAllZones = useMemo(
    () => rankedZones.reduce((sum, r) => sum + r.freeCount, 0),
    [rankedZones]
  );

  return (
    <div className="space-y-2.5">
      {collapsible && mapMode === 'collapsed' ? (
        <button
          type="button"
          onClick={() => setMapMode('compact')}
          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-[#0054A6]/40 flex items-center justify-between gap-3 cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#0054A6]/10 dark:bg-sky-500/15 text-[#0054A6] dark:text-sky-400 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </span>
            <div className="text-start min-w-0">
              <div className="text-[13px] font-bold text-slate-900 dark:text-white truncate leading-tight">
                {isAr ? 'خريطة المواقف' : 'Parking Map'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {isAr
                  ? `${rankedZones.length} مناطق · ${totalFreeAllZones} موقف متاح`
                  : `${rankedZones.length} zones · ${totalFreeAllZones} free bays`}
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0054A6] dark:text-sky-400 shrink-0">
            <span>{isAr ? 'إظهار' : 'Show'}</span>
            <ChevronDown className="w-4 h-4" />
          </span>
        </button>
      ) : (
      /* Yandex Maps Viewport Container */
      <div className="relative rounded-[24px] overflow-hidden border border-slate-200/70 dark:border-slate-800 bg-[#EEF3F0] dark:bg-slate-900 shadow-xs isolate z-0">
        {/* Top Floating Search Destination Bar + Optional Expand/Collapse Icons */}
        <div ref={searchWrapRef} className="absolute top-3 inset-x-3 z-[500] space-y-1.5">
          <div className="flex items-center gap-1.5">
            <div className="relative flex items-center flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder={
                  isAr
                    ? 'ابحث عن منطقة مواقف، كود، EV أو POD...'
                    : 'Search parking area, zone, EV or POD...'
                }
                className="w-full h-10 ps-10 pe-9 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/70 dark:border-slate-700 text-xs sm:text-[13px] text-slate-900 dark:text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute end-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear destination"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={locatingGps}
                  className="absolute end-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#0054A6] cursor-pointer"
                  aria-label={isAr ? 'أقرب موقف' : 'Find nearest parking'}
                >
                  <MapPin className="w-4 h-4" />
                </button>
              )}
            </div>
            {collapsible && (
              <>
                <button
                  type="button"
                  onClick={() => setMapMode((m) => (m === 'expanded' ? 'compact' : 'expanded'))}
                  title={
                    mapMode === 'expanded'
                      ? isAr ? 'تصغير الخريطة' : 'Shrink map'
                      : isAr ? 'توسيع الخريطة' : 'Expand map'
                  }
                  aria-label={
                    mapMode === 'expanded'
                      ? isAr ? 'تصغير الخريطة' : 'Shrink map'
                      : isAr ? 'توسيع الخريطة' : 'Expand map'
                  }
                  className="h-10 w-10 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/70 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-[#0054A6] shadow-sm flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  {mapMode === 'expanded' ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMapMode('collapsed')}
                  title={isAr ? 'إخفاء الخريطة' : 'Collapse map'}
                  aria-label={isAr ? 'إخفاء الخريطة' : 'Collapse map'}
                  className="h-10 w-10 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/70 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-[#0054A6] shadow-sm flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {/* Smart Parking Area & Zone Suggestions Dropdown */}
          {searchOpen && (
            <div className="max-h-[290px] overflow-y-auto rounded-2xl bg-white/98 dark:bg-slate-900/98 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-2xl divide-y divide-slate-100 dark:divide-slate-800">
              {smartSearchResults.areas.length > 0 && (
                <div>
                  <div className="px-3.5 py-1.5 bg-slate-50/90 dark:bg-slate-800/70 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {searchQuery.trim()
                      ? isAr ? 'مناطق المواقف المطابقة' : 'Matching Parking Areas'
                      : isAr ? 'مناطق المواقف' : 'Parking Areas'}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {smartSearchResults.areas.map((area) => (
                      <div
                        key={area.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-sky-50/60 dark:hover:bg-slate-800/70 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectArea?.(area.id);
                            if (area.firstZone) {
                              onSelectRecommendation(area.firstZone.zone.id, area.firstZone.bestBay?.id || 'AUTO');
                              setClickedPinZoneId(area.firstZone.zone.id);
                              setFocusedAreaZoneId(area.firstZone.zone.id);
                              if (mapRef.current) {
                                mapRef.current.setView([area.firstZone.coords.lat, area.firstZone.coords.lng], 14, { animate: true });
                              }
                            }
                            setSearchQuery('');
                            setSearchOpen(false);
                          }}
                          className="flex-1 min-w-0 text-start cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {isAr && area.nameAr ? area.nameAr : area.name}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 shrink-0">{area.code}</span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {area.zoneCount} {isAr ? 'مناطق فرعية' : 'zones'} ·{' '}
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {area.freeCount}/{area.totalCount} {isAr ? 'شاغر' : 'free'}
                            </span>{' '}
                            · {isAr ? 'من' : 'from'} {area.minRate} AED/h
                          </div>
                        </button>
                        {onToggleFavoriteArea && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavoriteArea(area.id);
                            }}
                            aria-label={area.isFav ? 'Remove favorite area' : 'Save area as favorite'}
                            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0 transition-colors"
                          >
                            <Heart
                              className={`w-4 h-4 transition-transform ${
                                area.isFav ? 'fill-rose-500 text-rose-500 scale-110' : 'text-slate-400 hover:text-rose-500'
                              }`}
                            />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {smartSearchResults.zones.length > 0 && (
                <div>
                  <div className="px-3.5 py-1.5 bg-slate-50/90 dark:bg-slate-800/70 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {searchQuery.trim()
                      ? isAr ? 'المواقف والمناطق الفرعية' : 'Matching Zones'
                      : isAr ? 'المواقف المفضلة' : 'Favorite Zones'}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {smartSearchResults.zones.map((item) => {
                      const zFav = favoriteZoneIds.includes(item.zone.id);
                      return (
                        <div
                          key={item.zone.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-sky-50/60 dark:hover:bg-slate-800/70 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (item.zone.areaId) onSelectArea?.(item.zone.areaId);
                              onSelectRecommendation(item.zone.id, item.bestBay?.id || 'AUTO');
                              setClickedPinZoneId(item.zone.id);
                              setFocusedAreaZoneId(item.zone.id);
                              setSearchQuery('');
                              setSearchOpen(false);
                              if (mapRef.current) {
                                mapRef.current.setView([item.coords.lat, item.coords.lng], 15, { animate: true });
                              }
                            }}
                            className="flex-1 min-w-0 text-start cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {item.zone.name} ({item.zone.code})
                              </span>
                              <span className="text-[10.5px] font-mono font-bold text-[#0054A6] dark:text-sky-400 shrink-0 tabular-nums">
                                {item.freeCount} {isAr ? 'شاغر' : 'free'}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                              {formatDistance(item.distanceMeters, isAr)} · {item.zone.tariffPeakAed} AED/h
                              {item.zone.areaName ? ` · ${item.zone.areaName}` : ''}
                            </div>
                          </button>
                          {onToggleFavoriteZone && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleFavoriteZone(item.zone.id);
                              }}
                              aria-label={zFav ? 'Remove favorite zone' : 'Save zone as favorite'}
                              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0 transition-colors"
                            >
                              <Heart
                                className={`w-4 h-4 transition-transform ${
                                  zFav ? 'fill-rose-500 text-rose-500 scale-110' : 'text-slate-400 hover:text-rose-500'
                                }`}
                              />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {smartSearchResults.areas.length === 0 && smartSearchResults.zones.length === 0 && (
                <div className="px-4 py-5 text-center space-y-2">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {isAr ? 'لم يتم العثور على منطقة مواقف مطابقة' : 'No matching parking area or zone found'}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-[#0054A6] dark:text-sky-300 cursor-pointer"
                  >
                    {isAr ? 'مسح البحث' : 'Clear search'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Interactive Map Canvas — Clean Map Surface (Search + Zoom/GPS + Blue P Signs Only) */}
        {!tileOffline ? (
          <div
            className={`w-full transition-[height] duration-200 ease-out relative ${
              mapMode === 'expanded'
                ? 'h-[430px] sm:h-[510px]'
                : compact
                  ? 'h-[235px] sm:h-[275px]'
                  : 'h-[300px] sm:h-[345px]'
            }`}
          >
            <div key="gmaps-epsg3857-locator" ref={mapContainerRef} className="w-full h-full z-0" />

            {/* Bottom-End Floating Zoom (+/-) & Locate-Me Stack */}
            <div className="absolute bottom-3.5 end-3.5 z-[450] flex flex-col gap-1.5">
              <div className="rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/70 dark:border-slate-700 shadow-md overflow-hidden flex flex-col divide-y divide-slate-200/70 dark:divide-slate-700">
                <button
                  type="button"
                  onClick={() => mapRef.current?.zoomIn(1)}
                  aria-label={isAr ? 'تكبير الخريطة' : 'Zoom in'}
                  className="h-9 w-9 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-[#E8F2FC] dark:hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => mapRef.current?.zoomOut(1)}
                  aria-label={isAr ? 'تصغير الخريطة' : 'Zoom out'}
                  className="h-9 w-9 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-[#E8F2FC] dark:hover:bg-slate-800 cursor-pointer transition-colors"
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
                className="h-10 w-10 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/70 dark:border-slate-700 text-[#0054A6] dark:text-sky-400 shadow-md flex items-center justify-center cursor-pointer hover:bg-[#E8F2FC] dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                <Crosshair className={`w-4.5 h-4.5 ${locatingGps ? 'animate-spin' : ''}`} />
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
      )}

      {locationNotice && mapMode !== 'collapsed' && (
        <div className="text-xs text-[#3B8B61] dark:text-emerald-400 px-1 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{locationNotice}</span>
        </div>
      )}

      {/* Compact Single-Row Selected Zone Action Bar (Visible only after selecting a zone) */}
      {showBookingBar && activeZoneMeta && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 flex items-center justify-between gap-2.5 shadow-[0_6px_18px_-10px_rgba(11,34,57,0.12)]">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="w-8 h-8 rounded-lg bg-[#0054A6] text-white font-black text-sm flex items-center justify-center shrink-0 ring-1 ring-inset ring-white/15">
              P
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold text-slate-900 dark:text-white truncate leading-tight">
                {activeZoneMeta.zone.name}
                {activeZoneMeta.freeCount > 0
                  ? ` · ${recommendedBayCode}`
                  : isAr
                    ? ' · ممتلئ'
                    : ' · Full'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums leading-tight mt-0.5">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {activeZoneMeta.freeCount} {isAr ? 'متاح' : 'free'}
                </span>
                {' · '}
                {activeZoneMeta.zone.tariffPeakAed} AED/hr
                {' · '}
                {formatDistance(activeZoneMeta.distanceMeters, isAr)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onConfirmToBook && activeZoneMeta.freeCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onConfirmToBook(activeZoneMeta.zone.id, recommendedBayId)
                }
                className="h-9 px-3.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ring-1 ring-inset ring-white/15 shadow-[0_6px_14px_-6px_rgba(0,84,166,0.4)] active:scale-[0.98] transition-all"
              >
                <Navigation className="w-3 h-3 shrink-0" />
                <span>{isAr ? 'احجز' : 'Book'}</span>
              </button>
            )}
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                aria-label={isAr ? 'إغلاق' : 'Dismiss'}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
