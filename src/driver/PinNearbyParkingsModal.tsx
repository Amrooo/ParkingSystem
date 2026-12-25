import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Compass,
  MapPin,
  Navigation,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';

interface ZoneLite {
  id: string;
  code?: string;
  name: string;
  lat?: number;
  lng?: number;
  tariffPeakAed?: number;
  parkingMode?: 'open' | 'closed';
}

interface SpaceLite {
  zoneId: string;
  type: string;
  status: string;
}

interface PinNearbyParkingsModalProps {
  open: boolean;
  onClose: () => void;
  isAr: boolean;
  zones: ZoneLite[];
  spaces: SpaceLite[];
  onSelectZoneToPay: (zoneId: string) => void;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(m: number, isAr: boolean): string {
  if (!Number.isFinite(m)) return isAr ? 'غير محدد' : 'N/A';
  if (m < 1000) return `${Math.round(m)} ${isAr ? 'م' : 'm'}`;
  return `${(m / 1000).toFixed(2)} ${isAr ? 'كم' : 'km'}`;
}

export const PinNearbyParkingsModal: React.FC<PinNearbyParkingsModalProps> = ({
  open,
  onClose,
  isAr,
  zones,
  spaces,
  onSelectZoneToPay,
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const pinMarkerRef = useRef<L.CircleMarker | null>(null);

  const defaultLat = zones.find((z) => Number.isFinite(z.lat))?.lat ?? 24.4945;
  const defaultLng = zones.find((z) => Number.isFinite(z.lng))?.lng ?? 54.3695;

  const [pin, setPin] = useState<{ lat: number; lng: number }>({ lat: defaultLat, lng: defaultLng });

  const nearbyZones = useMemo(() => {
    return zones
      .map((z) => {
        const zSpaces = spaces.filter((s) => s.zoneId === z.id && s.type !== 'Restricted');
        const freeCount = zSpaces.filter((s) => s.status === 'free').length;
        const typeCounts: Record<string, number> = {};
        for (const s of zSpaces) {
          typeCounts[s.type] = (typeCounts[s.type] || 0) + 1;
        }
        const dist =
          Number.isFinite(z.lat) && Number.isFinite(z.lng)
            ? haversineMeters(pin.lat, pin.lng, z.lat!, z.lng!)
            : Number.POSITIVE_INFINITY;
        return {
          zone: z,
          distanceM: dist,
          totalBays: zSpaces.length,
          freeBays: freeCount,
          typeCounts,
        };
      })
      .sort((a, b) => a.distanceM - b.distanceM);
  }, [zones, spaces, pin]);

  useEffect(() => {
    if (!open || !mapElRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(mapElRef.current, {
      center: [pin.lat, pin.lng],
      zoom: 14,
      zoomControl: true,
    });
    L.tileLayer('https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=en', {
      maxZoom: 21,
      attribution: '© Google Maps',
    }).addTo(map);

    // Zone markers
    zones.forEach((z) => {
      if (!Number.isFinite(z.lat) || !Number.isFinite(z.lng)) return;
      L.circleMarker([z.lat!, z.lng!], {
        radius: 9,
        color: '#0F2942',
        fillColor: '#0054A6',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindTooltip(`${z.code || z.id} — ${z.name}`)
        .addTo(map);
    });

    const marker = L.circleMarker([pin.lat, pin.lng], {
      radius: 10,
      color: '#FFFFFF',
      fillColor: '#E11D48',
      fillOpacity: 1,
      weight: 3,
    }).addTo(map);
    pinMarkerRef.current = marker;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const next = { lat: e.latlng.lat, lng: e.latlng.lng };
      setPin(next);
      marker.setLatLng([next.lat, next.lng]);
    });

    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  const useMyGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setPin(next);
      pinMarkerRef.current?.setLatLng([next.lat, next.lng]);
      mapRef.current?.flyTo([next.lat, next.lng], 15);
    });
  };

  const bayBadgeColor = (type: string) => {
    if (type === 'POD') return 'bg-sky-100 text-sky-800 border-sky-200';
    if (type === 'EV') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (type === 'Premium') return 'bg-amber-100 text-amber-800 border-amber-200';
    if (type === 'Loading') return 'bg-orange-100 text-orange-800 border-orange-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  return (
    <div
      className="fixed inset-0 z-[1250] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 36 }}
        animate={{ opacity: 1, y: 0 }}
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92dvh] rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#0F172A] shadow-2xl flex flex-col overflow-hidden mx-2 sm:mx-0"
      >
        <div className="bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] px-5 py-3.5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-rose-300" />
            <div>
              <h2 className="text-sm font-extrabold">
                {isAr ? 'حدد نقطة على الخريطة للبحث عن مواقف قريبة' : 'Drop a Pin — Nearby Parkings'}
              </h2>
              <p className="text-[10.5px] text-sky-100">
                {isAr
                  ? 'انقر في أي مكان بالخريطة لعرض المواقف وأنواعها والانتقال إليها'
                  : 'Tap anywhere on the map to view nearby zones, bay types & navigate'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative h-56 shrink-0">
          <div ref={mapElRef} className="w-full h-full" />
          <button
            type="button"
            onClick={useMyGps}
            className="absolute bottom-3 end-3 z-[500] px-3 py-1.5 rounded-full bg-white shadow-lg border border-slate-200 text-xs font-extrabold text-[#0F2942] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-[#0054A6]" />
            <span>{isAr ? 'موقعي' : 'My GPS'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          {nearbyZones.map(({ zone, distanceM, totalBays, freeBays, typeCounts }) => (
            <div
              key={zone.id}
              className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-black text-[#0F2942] dark:text-white truncate">
                    {zone.code || zone.id} — {zone.name}
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                    <span className="font-bold text-emerald-600">
                      {freeBays}/{totalBays} {isAr ? 'شاغر' : 'free'}
                    </span>
                    <span>·</span>
                    <span>
                      {zone.parkingMode === 'closed'
                        ? isAr ? 'موقف مغلق (رصد بالبوابة)' : 'Closed Lot (Gate)'
                        : isAr ? 'موقف مفتوح (بالسلوت)' : 'Open Lot (Slots)'}
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-mono text-[10.5px] font-black shrink-0">
                  {formatDistance(distanceM, isAr)}
                </span>
              </div>

              {/* Available Bay Types */}
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(typeCounts).map(([type, count]) => (
                  <span
                    key={type}
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${bayBadgeColor(type)}`}
                  >
                    {type === 'POD' && '♿ '}
                    {type === 'EV' && '⚡ '}
                    {type} ({count})
                  </span>
                ))}
                {Object.keys(typeCounts).length === 0 && (
                  <span className="text-[10px] text-slate-400">
                    {isAr ? 'موقف عام' : 'Standard Parking'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                {Number.isFinite(zone.lat) && Number.isFinite(zone.lng) && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${zone.lat},${zone.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[#0F2942] dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#0054A6]" />
                    <span>{isAr ? 'توجيه (Navigate)' : 'Navigate'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSelectZoneToPay(zone.id);
                    onClose();
                  }}
                  className="flex-1 h-8 rounded-xl bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>{isAr ? 'ادفع الآن' : 'Pay'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
};
