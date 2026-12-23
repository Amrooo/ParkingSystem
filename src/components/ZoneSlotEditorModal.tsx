import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CheckCircle2,
  Grid,
  MapPin,
  Pentagon,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { ParkingSpace, ParkingZone, SpaceType } from '../types/parkingHub';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';

interface LatLng {
  lat: number;
  lng: number;
}

interface EditableSlot {
  id?: string;
  code: string;
  type: SpaceType;
  lat: number;
  lng: number;
  angle: number;
  orientation: 'vertical' | 'parallel' | 'side';
  polygon: LatLng[];
}

const SLOT_COLORS: Record<string, string> = {
  Standard: '#0054A6',
  EV: '#10B981',
  POD: '#06B6D4',
  Premium: '#F59E0B',
  Restricted: '#E11D48',
  Loading: '#8B5CF6',
};

function buildSlotRectangle(
  center: LatLng,
  orientation: 'vertical' | 'parallel' | 'side',
  baseAngleDeg: number
): LatLng[] {
  const widthM = orientation === 'parallel' ? 5.8 : 2.5;
  const heightM = orientation === 'parallel' ? 2.3 : 5.0;
  const effectiveAngle = baseAngleDeg + (orientation === 'side' ? 45 : 0);
  const rad = (effectiveAngle * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const mPerLat = 111320;
  const mPerLng = 111320 * Math.cos((center.lat * Math.PI) / 180);
  const hw = widthM / 2;
  const hh = heightM / 2;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([dx, dy]) => {
    const rx = dx * cosA - dy * sinA;
    const ry = dx * sinA + dy * cosA;
    return {
      lat: +(center.lat + ry / mPerLat).toFixed(6),
      lng: +(center.lng + rx / mPerLng).toFixed(6),
    };
  });
}

function pointInPolygon(pt: LatLng, poly: LatLng[]): boolean {
  if (poly.length < 3) return true;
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

export function ZoneSlotEditorModal({
  open,
  zone,
  initialSpaces,
  lang,
  onClose,
  onSaved,
}: {
  open: boolean;
  zone: ParkingZone | null;
  initialSpaces: ParkingSpace[];
  lang: Language;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isAr = lang === 'ar';
  const isRtl = isRtlLanguage(lang);

  const [zoneName, setZoneName] = useState('');
  const [zoneAddress, setZoneAddress] = useState('');
  const [polygon, setPolygon] = useState<LatLng[]>([]);
  const [slots, setSlots] = useState<EditableSlot[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const [tool, setTool] = useState<'draw_slot' | 'draw_poly' | 'select'>('draw_slot');
  const [orientation, setOrientation] = useState<'vertical' | 'parallel' | 'side'>('vertical');
  const [slotType, setSlotType] = useState<SpaceType>('Standard');
  const [angleDeg, setAngleDeg] = useState<number>(0);
  const [autoCount, setAutoCount] = useState<number>(12);
  const [mapStyle, setMapStyle] = useState<'satellite' | 'streets'>('satellite');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const toolRef = useRef(tool);
  toolRef.current = tool;
  const orientationRef = useRef(orientation);
  orientationRef.current = orientation;
  const slotTypeRef = useRef(slotType);
  slotTypeRef.current = slotType;
  const angleRef = useRef(angleDeg);
  angleRef.current = angleDeg;
  const slotsRef = useRef(slots);
  slotsRef.current = slots;

  useEffect(() => {
    if (!open || !zone) return;
    setZoneName(zone.name || '');
    setZoneAddress(zone.address || '');
    const basePoly =
      Array.isArray(zone.polygon) && zone.polygon.length >= 3
        ? zone.polygon.map((p) => ({ lat: p.lat, lng: p.lng }))
        : [];
    setPolygon(basePoly);
    setSlots(
      initialSpaces.map((sp) => {
        const ang = typeof sp.angle === 'number' ? sp.angle : 0;
        const center: LatLng = {
          lat: sp.lat ?? zone.lat ?? 24.4945,
          lng: sp.lng ?? zone.lng ?? 54.3695,
        };
        const rect =
          Array.isArray(sp.vehicleBbox) && sp.vehicleBbox.length >= 3
            ? sp.vehicleBbox.map((p) => ({ lat: p.lat, lng: p.lng }))
            : buildSlotRectangle(center, 'vertical', ang);
        return {
          id: sp.id,
          code: sp.code,
          type: sp.type || 'Standard',
          lat: center.lat,
          lng: center.lng,
          angle: ang,
          orientation: 'vertical',
          polygon: rect,
        };
      })
    );
    setSelectedIdx(null);
    setErr(null);
    setTool('draw_slot');
  }, [open, zone, initialSpaces]);

  // Initialize Leaflet Google Maps
  useEffect(() => {
    if (!open || !zone || !mapDivRef.current || mapRef.current) return;
    const centerLat = zone.lat ?? 24.4945;
    const centerLng = zone.lng ?? 54.3695;
    const map = L.map(mapDivRef.current, {
      center: [centerLat, centerLng],
      zoom: 19,
      maxZoom: 21,
      zoomControl: true,
      attributionControl: false,
    });
    const tiles = L.tileLayer(
      `https://mt{s}.google.com/vt/lyrs=${mapStyle === 'satellite' ? 'y' : 'm'}&x={x}&y={y}&z={z}`,
      { subdomains: ['0', '1', '2', '3'], maxZoom: 21 }
    ).addTo(map);
    const layer = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const pt = { lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) };
      if (toolRef.current === 'draw_poly') {
        setPolygon((prev) => [...prev, pt]);
        return;
      }
      if (toolRef.current === 'draw_slot') {
        const curSlots = slotsRef.current;
        const typeNow = slotTypeRef.current;
        const prefix =
          typeNow === 'EV' ? 'EV' : typeNow === 'POD' ? 'PD' : typeNow === 'Restricted' ? 'RZ' : typeNow === 'Premium' ? 'PR' : 'PU';
        const nextNum = curSlots.filter((s) => s.type === typeNow).length + 1;
        let code = `${prefix}_${nextNum}`;
        let bump = nextNum;
        while (curSlots.some((s) => s.code === code)) {
          bump++;
          code = `${prefix}_${bump}`;
        }
        const newSlot: EditableSlot = {
          code,
          type: typeNow,
          lat: pt.lat,
          lng: pt.lng,
          angle: angleRef.current,
          orientation: orientationRef.current,
          polygon: buildSlotRectangle(pt, orientationRef.current, angleRef.current),
        };
        setSlots((prev) => {
          const next = [...prev, newSlot];
          setSelectedIdx(next.length - 1);
          return next;
        });
      }
    });

    mapRef.current = map;
    tileRef.current = tiles;
    layerRef.current = layer;
    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerRef.current = null;
    };
  }, [open, zone]);

  // Switch map layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    tileRef.current = L.tileLayer(
      `https://mt{s}.google.com/vt/lyrs=${mapStyle === 'satellite' ? 'y' : 'm'}&x={x}&y={y}&z={z}`,
      { subdomains: ['0', '1', '2', '3'], maxZoom: 21 }
    ).addTo(map);
  }, [mapStyle]);

  // Render polygon + slot rectangles
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (polygon.length >= 2) {
      L.polygon(
        polygon.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: '#0054A6',
          weight: 2.5,
          dashArray: '6, 5',
          fillColor: '#0054A6',
          fillOpacity: 0.08,
          interactive: false,
        }
      ).addTo(layer);
    }

    slots.forEach((slot, idx) => {
      const isSelected = idx === selectedIdx;
      const color = SLOT_COLORS[slot.type] || '#0054A6';
      const poly = L.polygon(
        slot.polygon.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: isSelected ? '#FACC15' : color,
          weight: isSelected ? 3 : 2,
          fillColor: color,
          fillOpacity: isSelected ? 0.65 : 0.42,
        }
      )
        .bindTooltip(`${slot.code} · ${slot.type} (${slot.angle}°)`, { direction: 'top' })
        .addTo(layer);

      poly.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        setSelectedIdx(idx);
      });
    });
  }, [polygon, slots, selectedIdx]);

  const handleAutoAdaptSlots = () => {
    if (!zone) return;
    const centerLat = zone.lat ?? 24.4945;
    const centerLng = zone.lng ?? 54.3695;
    const poly =
      polygon.length >= 3
        ? polygon
        : [
            { lat: centerLat - 0.0002, lng: centerLng - 0.0003 },
            { lat: centerLat - 0.0002, lng: centerLng + 0.0003 },
            { lat: centerLat + 0.0002, lng: centerLng + 0.0003 },
            { lat: centerLat + 0.0002, lng: centerLng - 0.0003 },
          ];

    const originLat = poly.reduce((s, p) => s + p.lat, 0) / poly.length;
    const originLng = poly.reduce((s, p) => s + p.lng, 0) / poly.length;
    const mPerLat = 111320;
    const mPerLng = 111320 * Math.cos((originLat * Math.PI) / 180);

    const localPoly = poly.map((p) => ({
      x: (p.lng - originLng) * mPerLng,
      y: (p.lat - originLat) * mPerLat,
    }));

    // Auto-align to the longest edge of the drawn parking polygon
    let longestLen = 0;
    let edgeAngleRad = 0;
    for (let i = 0; i < localPoly.length; i++) {
      const a = localPoly[i];
      const b = localPoly[(i + 1) % localPoly.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len > longestLen) {
        longestLen = len;
        edgeAngleRad = Math.atan2(b.y - a.y, b.x - a.x);
      }
    }

    const edgeAngleDeg = Math.round(((edgeAngleRad * 180) / Math.PI + 360) % 360);
    setAngleDeg(edgeAngleDeg);

    const cosT = Math.cos(-edgeAngleRad);
    const sinT = Math.sin(-edgeAngleRad);
    const cosB = Math.cos(edgeAngleRad);
    const sinB = Math.sin(edgeAngleRad);

    const uvPoly = localPoly.map((p) => ({
      u: p.x * cosT - p.y * sinT,
      v: p.x * sinT + p.y * cosT,
    }));
    const toLatLng = (u: number, v: number): LatLng => {
      const x = u * cosB - v * sinB;
      const y = u * sinB + v * cosB;
      return {
        lat: +(originLat + y / mPerLat).toFixed(6),
        lng: +(originLng + x / mPerLng).toFixed(6),
      };
    };

    const minU = Math.min(...uvPoly.map((p) => p.u));
    const maxU = Math.max(...uvPoly.map((p) => p.u));
    const minV = Math.min(...uvPoly.map((p) => p.v));
    const maxV = Math.max(...uvPoly.map((p) => p.v));
    const spanU = Math.max(4, maxU - minU);
    const spanV = Math.max(3, maxV - minV);

    const rowCount = spanV < 7.5 ? 1 : spanV < 17.5 ? 2 : Math.max(2, Math.min(4, Math.floor(spanV / 6.5)));
    const colsPerRow = Math.max(1, Math.ceil(autoCount / rowCount));
    const bayW = orientation === 'parallel' ? 5.6 : Math.min(2.6, Math.max(2.0, (spanU / colsPerRow) * 0.88));
    const bayH = orientation === 'parallel' ? 2.3 : Math.min(5.0, Math.max(3.2, (spanV / rowCount) * 0.78));
    const extraTiltRad = orientation === 'side' ? (45 * Math.PI) / 180 : 0;

    const generated: EditableSlot[] = [];
    for (let r = 0; r < rowCount && generated.length < autoCount; r++) {
      const vPos = rowCount === 1 ? (minV + maxV) / 2 : minV + ((r + 0.5) / rowCount) * spanV;
      const padU = Math.min(bayW * 0.55, spanU * 0.08);
      const usableU = Math.max(1, spanU - padU * 2);
      for (let c = 0; c < colsPerRow && generated.length < autoCount; c++) {
        const uPos = colsPerRow === 1 ? (minU + maxU) / 2 : minU + padU + (c / (colsPerRow - 1)) * usableU;
        const pt = toLatLng(uPos, vPos);
        if (poly.length >= 3 && !pointInPolygon(pt, poly)) continue;
        const hw = bayW / 2;
        const hh = bayH / 2;
        const cE = Math.cos(extraTiltRad);
        const sE = Math.sin(extraTiltRad);
        const rectPoly = [
          [-hw, -hh],
          [hw, -hh],
          [hw, hh],
          [-hw, hh],
        ].map(([du, dv]) => toLatLng(uPos + (du * cE - dv * sE), vPos + (du * sE + dv * cE)));
        const idx = generated.length + 1;
        const prefix =
          slotType === 'EV' ? 'EV' : slotType === 'POD' ? 'PD' : slotType === 'Restricted' ? 'RZ' : slotType === 'Premium' ? 'PR' : 'PU';
        generated.push({
          code: `${prefix}_${idx}`,
          type: slotType,
          lat: pt.lat,
          lng: pt.lng,
          angle: edgeAngleDeg,
          orientation,
          polygon: rectPoly,
        });
      }
    }

    if (generated.length === 0) {
      setErr(pickLang(lang, { en: 'No slots fit inside the polygon. Try adjusting the boundary or lowering slot count.', ar: 'لا تتسع المنطقة لهذا العدد. جرّب تعديل الحدود أو تقليل العدد.' }));
      return;
    }
    setErr(null);
    setSlots(generated);
    setSelectedIdx(null);
  };

  const selectedSlot = useMemo(
    () => (selectedIdx !== null && slots[selectedIdx] ? slots[selectedIdx] : null),
    [selectedIdx, slots]
  );

  const updateSelectedSlot = (patch: { angle?: number; type?: SpaceType; orientation?: 'vertical' | 'parallel' | 'side' }) => {
    if (selectedIdx === null) return;
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== selectedIdx) return s;
        const nextAngle = patch.angle ?? s.angle;
        const nextOrient = patch.orientation ?? s.orientation;
        return {
          ...s,
          angle: nextAngle,
          type: patch.type ?? s.type,
          orientation: nextOrient,
          polygon: buildSlotRectangle({ lat: s.lat, lng: s.lng }, nextOrient, nextAngle),
        };
      })
    );
  };

  const handleSave = async () => {
    if (!zone) return;
    setSaving(true);
    setErr(null);
    try {
      const res = await authFetch(`/api/hub/zones/${encodeURIComponent(zone.id)}/slots/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          zoneName: zoneName.trim() || zone.name,
          zoneAddress: zoneAddress.trim() || zone.address,
          polygon: polygon.length >= 3 ? polygon : undefined,
          mode: 'replace',
          slots: slots.map((s) => ({
            id: s.id,
            code: s.code,
            type: s.type,
            lat: s.lat,
            lng: s.lng,
            angle: s.angle,
            polygon: s.polygon,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save parking area changes');
      onSaved(
        pickLang(lang, {
          en: `Saved ${zone.code}: ${slots.length} slot(s) synced live!`,
          ar: `تم حفظ ${zone.code}: تم تحديث ${slots.length} موقف بنجاح!`,
        })
      );
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (!open || !zone || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1520] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin className="w-5 h-5 text-sky-200 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold truncate">
                {pickLang(lang, {
                  en: `Modify Area & Parking Slots — ${zone.code}`,
                  ar: `تعديل منطقة المواقف والمواقف — ${zone.code}`,
                })}
              </div>
              <div className="text-[11px] text-sky-100 truncate">
                {pickLang(lang, {
                  en: 'Draw rectangular slots, adjust rotation, or auto-adapt slots inside boundary',
                  ar: 'ارسم المواقف يدوياً، عدّل زاوية الدوران، أو وزّع المواقف تلقائياً داخل المنطقة',
                })}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Metadata + Tools */}
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0 bg-slate-50/70 dark:bg-slate-900">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <input
              type="text"
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              placeholder={isAr ? 'اسم المنطقة' : 'Zone Name'}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
            />
            <input
              type="text"
              value={zoneAddress}
              onChange={(e) => setZoneAddress(e.target.value)}
              placeholder={isAr ? 'العنوان' : 'Address'}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setMapStyle('satellite')}
                className={`flex-1 rounded-lg text-[11px] font-bold cursor-pointer ${mapStyle === 'satellite' ? 'bg-[#0054A6] text-white' : 'text-slate-500'}`}
              >
                {isAr ? 'قمر صناعي' : 'Satellite'}
              </button>
              <button
                type="button"
                onClick={() => setMapStyle('streets')}
                className={`flex-1 rounded-lg text-[11px] font-bold cursor-pointer ${mapStyle === 'streets' ? 'bg-[#0054A6] text-white' : 'text-slate-500'}`}
              >
                {isAr ? 'خريطة' : 'Streets'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                ['draw_slot', Pentagon, isAr ? 'رسم موقف' : 'Draw Slot'],
                ['draw_poly', MapPin, isAr ? 'تعديل الحدود' : 'Edit Geofence'],
                ['select', Grid, isAr ? 'تحديد / تعديل' : 'Select / Rotate'],
              ] as const).map(([key, Icon, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTool(key)}
                  className={`h-8 px-2.5 rounded-lg font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                    tool === key
                      ? 'bg-[#0054A6] text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}

              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as any)}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold"
              >
                <option value="vertical">{isAr ? 'عمودي (2.5×5m)' : 'Vertical (2.5×5m)'}</option>
                <option value="parallel">{isAr ? 'موازي (5.8×2.3m)' : 'Parallel (5.8×2.3m)'}</option>
                <option value="side">{isAr ? 'مائل 45°' : 'Side 45°'}</option>
              </select>

              <select
                value={slotType}
                onChange={(e) => setSlotType(e.target.value as SpaceType)}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold"
              >
                <option value="Standard">{isAr ? 'عادي' : 'Standard'}</option>
                <option value="EV">EV</option>
                <option value="POD">POD</option>
                <option value="Premium">{isAr ? 'مميز' : 'Premium'}</option>
                <option value="Restricted">{isAr ? 'ممنوع' : 'Restricted'}</option>
              </select>

              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <button type="button" onClick={() => setAngleDeg((a) => (a - 15 + 360) % 360)} className="h-8 px-1.5 hover:bg-slate-100 cursor-pointer" title="-15°">
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 font-mono text-[10.5px] font-extrabold w-10 text-center">{angleDeg}°</span>
                <button type="button" onClick={() => setAngleDeg((a) => (a + 15) % 360)} className="h-8 px-1.5 hover:bg-slate-100 cursor-pointer" title="+15°">
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Auto-Adapt Controls */}
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={48}
                value={autoCount}
                onChange={(e) => setAutoCount(Math.max(1, Math.min(48, Number(e.target.value) || 12)))}
                className="w-14 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[11px] font-bold text-center"
              />
              <button
                type="button"
                onClick={handleAutoAdaptSlots}
                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isAr ? 'توزيع تلقائي' : 'Auto-Adapt Slots'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Map Canvas */}
        <div className="relative flex-1 min-h-[340px]">
          <div ref={mapDivRef} className="w-full h-full min-h-[340px] z-0" />
          {err && (
            <div className="absolute top-3 start-3 z-[400] max-w-sm px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold shadow-lg">
              {err}
            </div>
          )}

          {/* Selected Slot Quick Control Pill */}
          {selectedSlot && (
            <div className="absolute bottom-3 start-3 end-3 sm:end-auto z-[400] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-2xl p-2.5 shadow-xl flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded bg-[#0F2942] text-white font-mono font-black">
                {selectedSlot.code}
              </span>
              <select
                value={selectedSlot.type}
                onChange={(e) => updateSelectedSlot({ type: e.target.value as SpaceType })}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold"
              >
                <option value="Standard">Standard</option>
                <option value="EV">EV</option>
                <option value="POD">POD</option>
                <option value="Premium">Premium</option>
                <option value="Restricted">Restricted</option>
              </select>
              <select
                value={selectedSlot.orientation}
                onChange={(e) => updateSelectedSlot({ orientation: e.target.value as any })}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold"
              >
                <option value="vertical">Vertical</option>
                <option value="parallel">Parallel</option>
                <option value="side">Side 45°</option>
              </select>
              <input
                type="range"
                min={0}
                max={355}
                step={5}
                value={selectedSlot.angle}
                onChange={(e) => updateSelectedSlot({ angle: Number(e.target.value) })}
                className="w-24 accent-[#0054A6]"
              />
              <span className="font-mono text-[10.5px] font-bold w-9">{selectedSlot.angle}°</span>
              <button
                type="button"
                onClick={() => {
                  setSlots((prev) => prev.filter((_, i) => i !== selectedIdx));
                  setSelectedIdx(null);
                }}
                className="h-8 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white inline-flex items-center gap-1 font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'حذف' : 'Delete'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300 font-mono font-extrabold">
              {slots.length} {isAr ? 'موقف' : 'slots'}
            </span>
            <button
              type="button"
              onClick={() => {
                if (tool === 'draw_poly') setPolygon((p) => p.slice(0, -1));
                else setSlots((s) => s.slice(0, -1));
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'تراجع' : 'Undo'}</span>
            </button>
            {tool === 'draw_poly' && (
              <button
                type="button"
                onClick={() => setPolygon([])}
                className="h-8 px-2.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 font-bold cursor-pointer"
              >
                {isAr ? 'مسح الحدود' : 'Clear Polygon'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="h-9 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <CheckCircle2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isAr ? 'حفظ التعديلات' : 'Save Changes to Area'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
