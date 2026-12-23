import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  LogOut,
  MapPin,
  Moon,
  Navigation,
  Phone,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Sun,
  Truck,
  User,
  Wallet,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import type { AuthSessionUser } from '../types/parkingHub';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';
import { SaaedLogo } from './BrandLogos';
import { Icon3DTowingTruck } from './Rich3DIcons';

type TowingStage = 'submitted' | 'approved' | 'assigned' | 'arrived' | 'in_action' | 'closed' | 'rejected';

interface TowingFleetUnit {
  id: string;
  name: string;
  nameAr: string;
  type: 'flatbed' | 'ev_flatbed' | 'roadside_van';
  plate: string;
  driverName: string;
  driverNameAr: string;
  phone: string;
  lat: number;
  lng: number;
  baseZone: string;
  status: 'available' | 'dispatched';
  activeRequestId?: string | null;
}

interface TowingRequestRecord {
  id: string;
  requesterType: 'public' | 'operations';
  driverId: string;
  customerName: string;
  plate: string;
  serviceKey: 'towing' | 'battery' | 'tire' | 'fuel' | 'lockout';
  serviceLabel: string;
  serviceLabelAr: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  dropoffAddress?: string;
  notes?: string;
  subtotalAed: number;
  vatAed: number;
  totalAed: number;
  paymentMethod: string;
  paymentReference: string;
  paidAt: string;
  status: TowingStage;
  assignedTruckId?: string | null;
  assignedTruckName?: string | null;
  assignedDriverName?: string | null;
  assignedDriverPhone?: string | null;
  dispatchNote?: string | null;
  actionSummary?: string | null;
  etaMin?: number | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  dispatchedAt?: string | null;
  arrivedAt?: string | null;
  actionStartedAt?: string | null;
  completedAt?: string | null;
  rejectionReason?: string | null;
  rating?: number | null;
  ratingComment?: string | null;
  ratedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TowingParkingArea {
  id: string;
  code: string;
  name: string;
  nameAr?: string;
  lat: number;
  lng: number;
}

const SIX_STAGES: Array<{ key: TowingStage; en: string; ar: string }> = [
  { key: 'submitted', en: 'Submitted', ar: 'تقديم' },
  { key: 'approved', en: 'Approved', ar: 'اعتماد' },
  { key: 'assigned', en: 'Assigned', ar: 'إسناد' },
  { key: 'arrived', en: 'Arrived', ar: 'وصول' },
  { key: 'in_action', en: 'In Action', ar: 'إجراء' },
  { key: 'closed', en: 'Closed', ar: 'إغلاق' },
];

function playIncomingChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [660, 880, 1046].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.11 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.26);
    });
  } catch {
    // ignore
  }
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatRelativeTime(iso: string, isAr: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return isAr ? 'الآن' : 'Just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return isAr ? `منذ ${min} د` : `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return isAr ? `منذ ${hrs} س` : `${hrs}h ago`;
  return new Date(iso).toLocaleString(isAr ? 'ar-AE' : 'en-GB', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TowingManagerPortal({
  user,
  lang,
  onChangeLang,
  onSignOut,
}: {
  user: AuthSessionUser;
  lang: Language;
  onChangeLang: (next: Language) => void;
  onSignOut: () => void;
}) {
  const isAr = lang === 'ar';
  const isRtl = isRtlLanguage(lang);

  const [dark, setDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [requests, setRequests] = useState<TowingRequestRecord[]>([]);
  const [fleet, setFleet] = useState<TowingFleetUnit[]>([]);
  const [parkingAreas, setParkingAreas] = useState<TowingParkingArea[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<'all' | 'pending' | 'active' | 'done' | 'fleet'>('all');
  const [requesterFilter, setRequesterFilter] = useState<'all' | 'public' | 'operations'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTruckId, setSelectedTruckId] = useState<string>('TOW-01');
  const [etaMin, setEtaMin] = useState<number>(12);
  const [dispatchNote, setDispatchNote] = useState('');
  const [actionSummary, setActionSummary] = useState('');
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [mapStyle, setMapStyle] = useState<'streets' | 'satellite'>('streets');
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; msg: string } | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string>('');

  const prevSubmittedIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);

  const showToast = useCallback((tone: 'ok' | 'err', msg: string) => {
    setToast({ tone, msg });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('parkhub_theme', next ? 'dark' : 'light');
    } catch {
      // ignore
    }
  };

  const loadQueue = useCallback(async () => {
    try {
      const [res, hubRes] = await Promise.all([
        authFetch('/api/towing/requests'),
        authFetch('/api/hub/state').catch(() => null),
      ]);
      const data = await res.json();
      const nextReqs: TowingRequestRecord[] = Array.isArray(data?.requests) ? data.requests : [];
      const nextFleet: TowingFleetUnit[] = Array.isArray(data?.fleet) ? data.fleet : [];

      if (hubRes && hubRes.ok) {
        try {
          const hubData = await hubRes.json();
          if (Array.isArray(hubData?.parkingAreas)) {
            setParkingAreas(hubData.parkingAreas);
          }
        } catch {
          // ignore
        }
      }

      const currentSubmitted = new Set(nextReqs.filter((r) => r.status === 'submitted').map((r) => r.id));
      if (initialLoadedRef.current) {
        let hasNew = false;
        currentSubmitted.forEach((id) => {
          if (!prevSubmittedIdsRef.current.has(id)) hasNew = true;
        });
        if (hasNew) {
          if (soundEnabled) playIncomingChime();
          showToast(
            'ok',
            pickLang(lang, {
              en: 'New support/towing request received!',
              ar: 'تم استلام طلب دعم وسحب جديد!',
            })
          );
        }
      }
      prevSubmittedIdsRef.current = currentSubmitted;
      initialLoadedRef.current = true;

      setRequests(nextReqs);
      setFleet(nextFleet);
      setLastSyncAt(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

      setSelectedId((prev) => {
        if (prev && nextReqs.some((r) => r.id === prev)) return prev;
        const urgent = nextReqs.find((r) => r.status === 'submitted' || r.status === 'approved');
        return urgent?.id || nextReqs[0]?.id || null;
      });
    } catch {
      // non-blocking
    }
  }, [lang, showToast, soundEnabled]);

  useEffect(() => {
    void loadQueue();
    const timer = window.setInterval(() => void loadQueue(), 4000);
    return () => window.clearInterval(timer);
  }, [loadQueue]);

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onmessage = () => void loadQueue();
    } catch {
      // polling handles fallback
    }
    return () => {
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };
  }, [loadQueue]);

  const selectedReq = useMemo(
    () => requests.find((r) => r.id === selectedId) || null,
    [requests, selectedId]
  );

  useEffect(() => {
    if (!selectedReq) return;
    setRejectMode(false);
    setRejectReason('');
    if (selectedReq.assignedTruckId) {
      setSelectedTruckId(selectedReq.assignedTruckId);
    } else {
      const avail = fleet.find((f) => f.status === 'available') || fleet[0];
      if (avail) setSelectedTruckId(avail.id);
    }
    if (selectedReq.etaMin) setEtaMin(selectedReq.etaMin);
    setDispatchNote(selectedReq.dispatchNote || '');
    setActionSummary(selectedReq.actionSummary || '');
  }, [selectedReq?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedArea = useMemo(
    () => (selectedAreaId === 'ALL' ? null : parkingAreas.find((a) => a.id === selectedAreaId) || null),
    [parkingAreas, selectedAreaId]
  );

  const areaScopedRequests = useMemo(() => {
    if (!selectedArea) return requests;
    const areaTokens = [selectedArea.code, selectedArea.name, selectedArea.nameAr]
      .filter(Boolean)
      .map((t) => String(t).toLowerCase());
    return requests.filter((r) => {
      const addr = `${r.pickupAddress || ''} ${r.dropoffAddress || ''}`.toLowerCase();
      if (areaTokens.some((tok) => tok.length >= 2 && addr.includes(tok))) return true;
      if (
        Number.isFinite(r.pickupLat) &&
        Number.isFinite(r.pickupLng) &&
        Number.isFinite(selectedArea.lat) &&
        Number.isFinite(selectedArea.lng)
      ) {
        return haversineMeters(r.pickupLat, r.pickupLng, selectedArea.lat, selectedArea.lng) <= 3500;
      }
      return false;
    });
  }, [requests, selectedArea]);

  const kpis = useMemo(() => {
    const pending = areaScopedRequests.filter((r) => r.status === 'submitted' || r.status === 'approved').length;
    const active = areaScopedRequests.filter((r) => ['assigned', 'arrived', 'in_action'].includes(r.status)).length;
    const closed = areaScopedRequests.filter((r) => r.status === 'closed').length;
    const availableFleet = fleet.filter((f) => f.status === 'available').length;
    const revenueAed = areaScopedRequests
      .filter((r) => r.status !== 'rejected')
      .reduce((acc, r) => acc + (Number(r.totalAed) || 0), 0);
    return { pending, active, closed, availableFleet, totalFleet: fleet.length || 3, revenueAed };
  }, [areaScopedRequests, fleet]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return areaScopedRequests.filter((r) => {
      if (requesterFilter !== 'all' && r.requesterType !== requesterFilter) return false;
      if (filterTab === 'pending' && r.status !== 'submitted' && r.status !== 'approved') return false;
      if (filterTab === 'active' && !['assigned', 'arrived', 'in_action'].includes(r.status)) return false;
      if (filterTab === 'done' && !['closed', 'rejected'].includes(r.status)) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.plate.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.pickupAddress.toLowerCase().includes(q) ||
        r.serviceLabel.toLowerCase().includes(q)
      );
    });
  }, [areaScopedRequests, filterTab, requesterFilter, searchQuery]);

  // Initialize Google Maps Dispatch Board
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [24.4945, 54.3695],
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
      crs: L.CRS.EPSG3857,
    });
    const tiles = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '© Google Maps',
    }).addTo(map);
    const overlays = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    tileLayerRef.current = tiles;
    overlayLayerRef.current = overlays;
    setTimeout(() => map.invalidateSize(), 200);
    return () => {
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (tileLayerRef.current) map.removeLayer(tileLayerRef.current);
    const lyrs = mapStyle === 'satellite' ? 'y' : 'm';
    tileLayerRef.current = L.tileLayer(`https://mt{s}.google.com/vt/lyrs=${lyrs}&x={x}&y={y}&z={z}`, {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '© Google Maps',
    }).addTo(map);
  }, [mapStyle]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const overlays = overlayLayerRef.current;
    if (!map || !overlays) return;
    overlays.clearLayers();

    fleet.forEach((truck) => {
      const isAvail = truck.status === 'available';
      const isChosen =
        selectedReq?.assignedTruckId === truck.id ||
        ((selectedReq?.status === 'submitted' || selectedReq?.status === 'approved') && selectedTruckId === truck.id);
      const icon = L.divIcon({
        className: 'towing-fleet-marker',
        html: `<div style="display:flex;align-items:center;gap:5px;padding:3px 9px 3px 5px;border-radius:999px;background:${
          isAvail ? 'linear-gradient(135deg,#0F2942,#0054A6)' : 'linear-gradient(135deg,#EA580C,#F59E0B)'
        };color:#fff;font-size:10px;font-weight:900;white-space:nowrap;border:2px solid ${
          isChosen ? '#FDE047' : '#fff'
        };box-shadow:0 6px 16px rgba(15,41,66,0.42);">
          <img src="/assets/icons/dispatch-towing-3d.png?v=1" alt="Tow Truck" style="width:22px;height:22px;border-radius:999px;background:#fff;object-fit:contain;padding:1px;" />
          <span>${truck.id}</span>
        </div>`,
        iconSize: [86, 28],
        iconAnchor: [43, 14],
      });
      L.marker([truck.lat, truck.lng], { icon })
        .bindPopup(
          `<div style="font-family:system-ui;font-size:12px;">
            <b>${truck.name}</b><br/>
            Plate: <code>${truck.plate}</code><br/>
            Driver: ${truck.driverName}<br/>
            Status: <b>${isAvail ? 'Available' : 'Dispatched'}</b>
          </div>`
        )
        .addTo(overlays);
    });

    requests
      .filter((r) => r.status !== 'closed' && r.status !== 'rejected')
      .forEach((reqItem) => {
        const isSelected = reqItem.id === selectedReq?.id;
        const bg =
          reqItem.status === 'submitted'
            ? '#EA580C'
            : reqItem.status === 'approved'
              ? '#D97706'
              : reqItem.status === 'in_action'
                ? '#7C3AED'
                : reqItem.status === 'arrived'
                  ? '#0D9488'
                  : '#0054A6';
        const icon = L.divIcon({
          className: 'towing-req-marker',
          html: `<div style="display:flex;flex-direction:column;align-items:center;">
            <div style="padding:4px 9px;border-radius:10px;background:${bg};color:#fff;font-size:10px;font-weight:900;white-space:nowrap;border:${
            isSelected ? '3px solid #FDE047' : '2px solid #fff'
          };box-shadow:0 6px 16px rgba(0,0,0,0.38);transform:${isSelected ? 'scale(1.12)' : 'scale(1)'};">
              ${reqItem.plate} · ${reqItem.status.replace(/_/g, ' ').toUpperCase()}
            </div>
            <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${bg};margin-top:-1px;"></div>
          </div>`,
          iconSize: [128, 34],
          iconAnchor: [64, 34],
        });
        const marker = L.marker([reqItem.pickupLat, reqItem.pickupLng], { icon }).addTo(overlays);
        marker.on('click', () => {
          setSelectedId(reqItem.id);
          setRequestModalOpen(true);
        });
      });

    if (selectedArea && Number.isFinite(selectedArea.lat) && Number.isFinite(selectedArea.lng)) {
      L.circle([selectedArea.lat, selectedArea.lng], {
        radius: 260,
        color: '#0054A6',
        weight: 2,
        dashArray: '6, 6',
        fillColor: '#0054A6',
        fillOpacity: 0.08,
      }).addTo(overlays);
      const areaIcon = L.divIcon({
        className: 'towing-area-pin',
        html: `<div style="padding:3px 9px;border-radius:999px;background:#0F2942;color:#fff;font-size:10px;font-weight:800;white-space:nowrap;border:2px solid #38BDF8;box-shadow:0 4px 12px rgba(15,41,66,0.35);">
          ${selectedArea.code} · ${isAr && selectedArea.nameAr ? selectedArea.nameAr : selectedArea.name}
        </div>`,
        iconSize: [140, 26],
        iconAnchor: [70, 13],
      });
      L.marker([selectedArea.lat, selectedArea.lng], { icon: areaIcon, interactive: false }).addTo(overlays);
    }

    if (selectedReq) {
      const truckForLine =
        fleet.find((f) => f.id === (selectedReq.assignedTruckId || selectedTruckId)) || fleet[0];
      if (truckForLine) {
        L.polyline(
          [
            [truckForLine.lat, truckForLine.lng],
            [selectedReq.pickupLat, selectedReq.pickupLng],
          ],
          {
            color: selectedReq.status === 'submitted' ? '#F97316' : '#0054A6',
            weight: 3,
            dashArray: '8, 8',
            opacity: 0.85,
          }
        ).addTo(overlays);
      }
      if (!selectedArea) {
        map.setView([selectedReq.pickupLat, selectedReq.pickupLng], 15, { animate: true });
      }
    }
  }, [requests, fleet, selectedReq, selectedTruckId, selectedArea, isAr]);

  // Fly map to selected parking area immediately when switched via dropdown
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (selectedArea && Number.isFinite(selectedArea.lat) && Number.isFinite(selectedArea.lng)) {
      map.setView([selectedArea.lat, selectedArea.lng], 15, { animate: true });
    } else if (selectedAreaId === 'ALL' && requests.length > 0) {
      map.setView([24.4945, 54.3695], 13, { animate: true });
    }
  }, [selectedAreaId, selectedArea]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleApproveOnly = async () => {
    if (!selectedReq) return;
    setBusy(true);
    try {
      const res = await authFetch(`/api/hub/towing/${encodeURIComponent(selectedReq.id)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: user.fullName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Approval failed');
      showToast('ok', pickLang(lang, { en: `Request ${selectedReq.id} approved! Now assign a towing truck.`, ar: `تم اعتماد الطلب ${selectedReq.id}! يمكنك الآن إسناد مركبة الونش.` }));
      await loadQueue();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to approve');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignTruck = async () => {
    if (!selectedReq) return;
    setBusy(true);
    try {
      const res = await authFetch(`/api/hub/towing/${encodeURIComponent(selectedReq.id)}/approve-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          truckId: selectedTruckId,
          etaMin,
          actor: user.fullName,
          dispatchNote: dispatchNote.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Assignment failed');
      showToast(
        'ok',
        pickLang(lang, {
          en: `Assigned ${data.truck?.name || selectedTruckId} (ETA ${etaMin}m) to ${selectedReq.plate}.`,
          ar: `تم إسناد وتوجيه ${data.truck?.nameAr || selectedTruckId} للمركبة ${selectedReq.plate}.`,
        })
      );
      await loadQueue();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to assign truck');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusUpdate = async (
    reqId: string,
    status: 'arrived' | 'in_action' | 'closed' | 'rejected',
    reason?: string
  ) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/hub/towing/${encodeURIComponent(reqId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          reason,
          actionSummary: actionSummary.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Update failed');
      showToast(
        'ok',
        pickLang(lang, {
          en: `Order ${reqId} moved to ${status.replace(/_/g, ' ').toUpperCase()}.`,
          ar: `تم تحديث حالة الطلب ${reqId} بنجاح.`,
        })
      );
      setRejectMode(false);
      setRejectReason('');
      await loadQueue();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to update status');
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = (status: TowingStage) => {
    switch (status) {
      case 'submitted':
        return { cls: 'bg-amber-500 text-white animate-pulse', en: '1. Submitted', ar: '1. تقديم' };
      case 'approved':
        return { cls: 'bg-orange-500 text-white', en: '2. Approved', ar: '2. معتمد' };
      case 'assigned':
        return { cls: 'bg-[#0054A6] text-white', en: '3. Assigned', ar: '3. مسند' };
      case 'arrived':
        return { cls: 'bg-teal-600 text-white', en: '4. Arrived', ar: '4. وصل' };
      case 'in_action':
        return { cls: 'bg-violet-600 text-white', en: '5. In Action', ar: '5. إجراء' };
      case 'closed':
        return { cls: 'bg-emerald-600 text-white', en: '6. Closed', ar: '6. مغلق' };
      default:
        return { cls: 'bg-rose-600 text-white', en: 'Declined', ar: 'مرفوض' };
    }
  };

  const stageAccent = (status: TowingStage) => {
    switch (status) {
      case 'submitted':
        return { border: 'border-s-amber-500', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300', bar: 'bg-amber-500' };
      case 'approved':
        return { border: 'border-s-orange-500', dot: 'bg-orange-500', text: 'text-orange-700 dark:text-orange-300', bar: 'bg-orange-500' };
      case 'assigned':
        return { border: 'border-s-[#0054A6]', dot: 'bg-[#0054A6]', text: 'text-[#0054A6] dark:text-sky-300', bar: 'bg-[#0054A6]' };
      case 'arrived':
        return { border: 'border-s-teal-600', dot: 'bg-teal-600', text: 'text-teal-700 dark:text-teal-300', bar: 'bg-teal-600' };
      case 'in_action':
        return { border: 'border-s-violet-600', dot: 'bg-violet-600', text: 'text-violet-700 dark:text-violet-300', bar: 'bg-violet-600' };
      case 'closed':
        return { border: 'border-s-emerald-600', dot: 'bg-emerald-600', text: 'text-emerald-700 dark:text-emerald-300', bar: 'bg-emerald-600' };
      default:
        return { border: 'border-s-rose-600', dot: 'bg-rose-600', text: 'text-rose-700 dark:text-rose-300', bar: 'bg-rose-600' };
    }
  };

  const formatUaeTime = (iso?: string | null) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString(isAr ? 'ar-AE' : 'en-GB', {
        timeZone: 'Asia/Dubai',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const formatUaeDateTime = (iso?: string | null) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString(isAr ? 'ar-AE' : 'en-GB', {
        timeZone: 'Asia/Dubai',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const getStageTimestamp = (reqItem: TowingRequestRecord, key: TowingStage): string => {
    switch (key) {
      case 'submitted':
        return formatUaeTime(reqItem.createdAt);
      case 'approved':
        return formatUaeTime(reqItem.approvedAt);
      case 'assigned':
        return formatUaeTime(reqItem.dispatchedAt);
      case 'arrived':
        return formatUaeTime(reqItem.arrivedAt);
      case 'in_action':
        return formatUaeTime(reqItem.actionStartedAt);
      case 'closed':
        return formatUaeTime(reqItem.completedAt);
      default:
        return '';
    }
  };

  const renderSixStageStepper = (reqItem: TowingRequestRecord) => {
    const currentIdx = reqItem.status === 'rejected' ? -1 : SIX_STAGES.findIndex((s) => s.key === reqItem.status);
    const progressPct = currentIdx <= 0 ? 0 : Math.min(100, (currentIdx / (SIX_STAGES.length - 1)) * 100);
    return (
      <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 px-3 pt-4 pb-3">
        <div className="relative">
          {/* Background track */}
          <div className="absolute top-3.5 inset-x-[8.33%] h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
          {/* Animated filled track */}
          {reqItem.status !== 'rejected' && (
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `calc(${progressPct}% * 0.8334)` }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="absolute top-3.5 start-[8.33%] h-1 rounded-full bg-gradient-to-r from-emerald-500 via-[#0054A6] to-[#0284C7]"
            />
          )}
          <div className="relative grid grid-cols-6 gap-1">
            {SIX_STAGES.map((st, idx) => {
              const completed = currentIdx > idx;
              const active = currentIdx === idx;
              const ts = getStageTimestamp(reqItem, st.key);
              return (
                <div key={st.key} className="flex flex-col items-center text-center">
                  <motion.div
                    initial={{ scale: 0.9 }}
                    animate={{ scale: active ? 1.12 : 1 }}
                    transition={{ duration: 0.25 }}
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-[10.5px] font-black border-2 transition-colors ${
                      active
                        ? 'bg-[#0054A6] border-sky-200 dark:border-sky-800 text-white shadow-md shadow-[#0054A6]/35 ring-4 ring-[#0054A6]/15'
                        : completed
                          ? 'bg-emerald-500 border-emerald-200 dark:border-emerald-800 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-400'
                    }`}
                  >
                    {completed ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                  </motion.div>
                  <div
                    className={`mt-1.5 text-[10px] font-extrabold leading-tight ${
                      active
                        ? 'text-[#0054A6] dark:text-sky-300'
                        : completed
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {isAr ? st.ar : st.en}
                  </div>
                  <div className="mt-0.5 text-[9px] font-mono text-slate-400 tabular-nums h-3">
                    {ts || ''}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {reqItem.status === 'rejected' && (
          <div className="mt-2.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {pickLang(lang, { en: 'Request Declined', ar: 'تم رفض الطلب' })}
              {reqItem.rejectionReason ? ` — ${reqItem.rejectionReason}` : ''}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen lg:h-dvh lg:overflow-hidden bg-[#EEF4FA] dark:bg-[#070B13] text-slate-900 dark:text-slate-100 flex flex-col"
    >
      {/* Unified Ecosystem Theme Header with Centered SAAED Logo */}
      <header className="sticky top-0 z-40 shrink-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 grid grid-cols-3 items-center gap-3">
          {/* Left: Role Title + Live Sync */}
          <div className="flex items-center gap-2.5 min-w-0">
            <Icon3DTowingTruck className="w-10 h-10 shrink-0 drop-shadow-sm" />
            <div className="min-w-0 hidden sm:block">
              <div className="text-xs font-extrabold text-[#0F2942] dark:text-white truncate">
                {pickLang(lang, { en: 'Towing Command Portal', ar: 'مركز عمليات السحب والونش' })}
              </div>
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="truncate">
                  {pickLang(lang, { en: 'Live Sync', ar: 'مباشر' })} {lastSyncAt && `· ${lastSyncAt}`}
                </span>
              </div>
            </div>
          </div>

          {/* Center: SAAED Logo Nicely Centered */}
          <div className="flex items-center justify-center">
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex items-center justify-center"
            >
              <SaaedLogo className="h-9 sm:h-10 w-auto" />
            </motion.div>
          </div>

          {/* Right: Controls & Manager Profile */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => void loadQueue()}
              title={pickLang(lang, { en: 'Refresh', ar: 'تحديث' })}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0054A6] flex items-center justify-center cursor-pointer transition-colors"
            >
              <RefreshCw className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                soundEnabled
                  ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400'
              }`}
            >
              {soundEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onChangeLang(isAr ? 'en' : 'ar')}
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0054A6] text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'EN' : 'عربي'}
            </button>
            <button
              type="button"
              onClick={toggleDark}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
            <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-100/90 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <div className="w-7 h-7 rounded-lg bg-[#0054A6] text-white flex items-center justify-center font-black text-[11px]">
                TM
              </div>
              <div className="leading-tight">
                <div className="text-[11px] font-extrabold text-slate-900 dark:text-white">
                  {isAr ? user.fullNameAr : user.fullName}
                </div>
                <div className="text-[9.5px] font-bold text-[#0054A6] dark:text-sky-400">
                  {isAr ? user.roleTitleAr : user.roleTitle}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{pickLang(lang, { en: 'Sign Out', ar: 'خروج' })}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Floating Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            className={`fixed top-20 end-4 z-[1500] max-w-sm px-4 py-3 rounded-2xl shadow-2xl border text-xs font-extrabold flex items-center gap-2 ${
              toast.tone === 'ok'
                ? 'bg-emerald-600 text-white border-emerald-400/40'
                : 'bg-rose-600 text-white border-rose-400/40'
            }`}
          >
            {toast.tone === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Workspace (No page scroll on desktop so action buttons stay visible) */}
      <main className="flex-1 min-h-0 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-2.5 flex flex-col gap-2.5 lg:overflow-hidden">
        {/* Permissions Scope Banner */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="shrink-0 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2 shadow-xs flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                {pickLang(lang, {
                  en: `${user.fullName} — Towing Manager Permissions`,
                  ar: `${user.fullNameAr} — صلاحيات مدير عمليات السحب`,
                })}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {pickLang(lang, {
                  en: '6-Stage Support Lifecycle: Submitted → Approved → Assigned → Arrived → In Action → Closed',
                  ar: 'دورة حياة طلب الدعم (6 مراحل): تقديم ← اعتماد ← إسناد ← وصول ← إجراء ← إغلاق',
                })}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
            {/* Parking Area Switcher Dropdown */}
            <div className="relative flex items-center min-w-[210px] max-w-[300px]">
              <MapPin className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400 pointer-events-none absolute start-3" />
              <select
                aria-label={pickLang(lang, { en: 'Parking Area', ar: 'منطقة المواقف' })}
                value={selectedAreaId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedAreaId(nextId);
                  if (nextId !== 'ALL') {
                    const area = parkingAreas.find((a) => a.id === nextId);
                    if (area) {
                      showToast(
                        'ok',
                        pickLang(lang, {
                          en: `Switched to ${area.code} — ${area.name}`,
                          ar: `تم التبديل إلى ${area.code} — ${area.nameAr || area.name}`,
                        })
                      );
                    }
                  }
                }}
                className="w-full h-9 appearance-none ps-8 pe-8 rounded-xl border border-[#0054A6]/35 dark:border-sky-500/40 bg-sky-50/70 dark:bg-slate-800 hover:border-[#0054A6] focus:border-[#0054A6] text-xs font-extrabold text-[#0F2942] dark:text-white cursor-pointer outline-none truncate"
              >
                <option value="ALL">
                  {pickLang(lang, {
                    en: `All Parking Areas (${requests.length})`,
                    ar: `جميع مناطق المواقف (${requests.length})`,
                  })}
                </option>
                {parkingAreas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.code} — {isAr && area.nameAr ? area.nameAr : area.name}
                  </option>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute end-2.5 w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </div>
            {[
              { en: 'Public & Ops Support Orders', ar: 'طلبات الجمهور والعمليات' },
              { en: 'Approve & Assign Trucks', ar: 'اعتماد وإسناد الونش' },
              { en: 'Live 6-Stage Tracking', ar: 'تتبع مباشر (6 مراحل)' },
            ].map((perm) => (
              <span
                key={perm.en}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>{isAr ? perm.ar : perm.en}</span>
              </span>
            ))}
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
              <Lock className="w-3 h-3" />
              <span>{pickLang(lang, { en: 'Towing Scope Only', ar: 'صلاحية السحب فقط' })}</span>
            </span>
          </div>
        </motion.section>

        {/* Animated KPI Cards (Compact) */}
        <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            {
              tab: 'pending' as const,
              urgent: kpis.pending > 0,
              label: pickLang(lang, { en: 'Awaiting Approval / Assignment', ar: 'بانتظار الاعتماد / الإسناد' }),
              value: kpis.pending,
              sub: kpis.pending > 0
                ? pickLang(lang, { en: 'Tap to review & dispatch', ar: 'اضغط للاعتماد وتعيين الونش' })
                : pickLang(lang, { en: 'Queue clear', ar: 'لا توجد طلبات معلقة' }),
              icon: Clock,
            },
            {
              tab: 'active' as const,
              urgent: false,
              label: pickLang(lang, { en: 'Active In-Field Jobs', ar: 'مهام السحب الجارية' }),
              value: kpis.active,
              sub: pickLang(lang, { en: 'Assigned · Arrived · In Action', ar: 'مسند · وصل · قيد الإجراء' }),
              icon: Navigation,
            },
            {
              tab: 'fleet' as const,
              urgent: false,
              label: pickLang(lang, { en: 'Recovery Fleet Ready', ar: 'جاهزية أسطول الونش' }),
              value: `${kpis.availableFleet} / ${kpis.totalFleet}`,
              sub: pickLang(lang, { en: 'Available towing trucks', ar: 'مركبات سحب متاحة' }),
              icon: Truck,
            },
            {
              tab: 'done' as const,
              urgent: false,
              label: pickLang(lang, { en: 'Closed Jobs & Revenue', ar: 'الطلبات المغلقة والإيرادات' }),
              value: `AED ${kpis.revenueAed.toFixed(0)}`,
              sub: `${kpis.closed} ${pickLang(lang, { en: 'jobs closed', ar: 'مهمة مغلقة' })}`,
              icon: Wallet,
            },
          ].map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.button
                key={card.tab}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setFilterTab(card.tab)}
                className={`text-start px-3.5 py-2.5 rounded-2xl border transition-all cursor-pointer ${
                  card.urgent
                    ? 'bg-gradient-to-br from-amber-500 to-orange-600 text-white border-amber-400 shadow-lg shadow-amber-500/20'
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-[#0054A6] shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-extrabold uppercase tracking-wider ${card.urgent ? 'text-amber-100' : 'text-slate-500 dark:text-slate-400'}`}>
                    {card.label}
                  </span>
                  <Icon className={`w-4 h-4 ${card.urgent ? 'text-white animate-pulse' : 'text-[#0054A6] dark:text-sky-400'}`} />
                </div>
                <div className={`mt-1.5 text-2xl font-black ${card.urgent ? 'text-white' : 'text-[#0F2942] dark:text-white'}`}>
                  {card.value}
                </div>
                <div className={`text-[11px] font-semibold mt-0.5 ${card.urgent ? 'text-amber-50' : 'text-slate-500'}`}>
                  {card.sub}
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Split-Screen Dispatch Console (Fills remaining height with NO outer scroll) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* LEFT: Incoming Requests Queue / Fleet */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col min-h-[420px] lg:min-h-0 lg:h-full">
            <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800 space-y-2.5 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'all' as const, en: `All (${areaScopedRequests.length})`, ar: `الكل (${areaScopedRequests.length})` },
                  { id: 'pending' as const, en: `Pending (${kpis.pending})`, ar: `بانتظار الاعتماد (${kpis.pending})` },
                  { id: 'active' as const, en: `Active (${kpis.active})`, ar: `نشط (${kpis.active})` },
                  { id: 'done' as const, en: 'Closed', ar: 'مغلق' },
                  { id: 'fleet' as const, en: `Fleet (${fleet.length})`, ar: `الأسطول (${fleet.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                      filterTab === tab.id
                        ? 'bg-[#0054A6] text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {isAr ? tab.ar : tab.en}
                  </button>
                ))}
              </div>

              {filterTab !== 'fleet' && (
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={pickLang(lang, {
                        en: 'Search ID, plate, customer, address...',
                        ar: 'بحث برقم الطلب أو اللوحة أو الموقع...',
                      })}
                      className="w-full h-9 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold outline-none focus:border-[#0054A6]"
                    />
                  </div>
                  <select
                    value={requesterFilter}
                    onChange={(e) => setRequesterFilter(e.target.value as 'all' | 'public' | 'operations')}
                    className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-extrabold"
                  >
                    <option value="all">{isAr ? 'الكل (الجمهور + العمليات)' : 'All Sources'}</option>
                    <option value="public">{isAr ? 'الجمهور (العملاء)' : 'Public (Customer)'}</option>
                    <option value="operations">{isAr ? 'العمليات' : 'Operations'}</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {filterTab === 'fleet' ? (
                fleet.map((truck) => {
                  const assignedReq = requests.find((r) => r.id === truck.activeRequestId);
                  return (
                    <motion.div
                      key={truck.id}
                      layout
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Icon3DTowingTruck className="w-9 h-9 shrink-0" />
                          <div>
                            <div className="text-xs font-extrabold">{truck.id} · {isAr ? truck.nameAr : truck.name}</div>
                            <div className="text-[11px] font-mono text-slate-500">{truck.plate} · {truck.baseZone}</div>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            truck.status === 'available'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {truck.status === 'available' ? (isAr ? 'متاح' : 'Available') : isAr ? 'في مهمة' : 'Dispatched'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                        <span className="inline-flex items-center gap-1 font-bold">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          {isAr ? truck.driverNameAr : truck.driverName}
                        </span>
                        <a href={`tel:${truck.phone}`} className="inline-flex items-center gap-1 font-mono font-bold text-[#0054A6] dark:text-sky-400">
                          <Phone className="w-3 h-3" />
                          {truck.phone}
                        </a>
                      </div>
                      {assignedReq && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(assignedReq.id);
                            setRequestModalOpen(true);
                          }}
                          className="w-full py-1.5 px-2.5 rounded-xl bg-[#0054A6]/10 hover:bg-[#0054A6]/20 text-[#0054A6] dark:text-sky-300 text-[11px] font-extrabold text-start cursor-pointer"
                        >
                          {pickLang(lang, { en: 'Active Order:', ar: 'الطلب النشط:' })} {assignedReq.id} ({assignedReq.plate}) →
                        </button>
                      )}
                    </motion.div>
                  );
                })
              ) : filteredRequests.length === 0 ? (
                <div className="py-14 text-center space-y-2 text-slate-500">
                  <Truck className="w-10 h-10 mx-auto text-slate-300" />
                  <div className="text-sm font-extrabold text-slate-700 dark:text-slate-300">
                    {pickLang(lang, { en: 'No support requests in this view', ar: 'لا توجد طلبات دعم في هذا التصنيف' })}
                  </div>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {filteredRequests.map((r) => {
                    const badge = statusBadge(r.status);
                    const accent = stageAccent(r.status);
                    const active = r.id === selectedReq?.id;
                    const stepIdx = r.status === 'rejected' ? -1 : SIX_STAGES.findIndex((s) => s.key === r.status);
                    return (
                      <motion.div
                        key={r.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        onClick={() => setSelectedId(r.id)}
                        className={`group rounded-2xl border border-s-4 ${accent.border} transition-all cursor-pointer overflow-hidden ${
                          active
                            ? 'bg-sky-50/70 dark:bg-sky-950/30 border-[#0054A6]/50 ring-2 ring-[#0054A6]/15 shadow-md'
                            : 'bg-white dark:bg-slate-900/90 border-slate-200/80 dark:border-slate-800 hover:border-[#0054A6]/40 hover:shadow-sm'
                        }`}
                      >
                        <div className="p-3.5 space-y-2.5">
                          {/* Row 1: ID, Plate, Source & Stage Pill */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                              <span className="font-mono text-[10.5px] font-black text-slate-700 dark:text-slate-200">
                                {r.id}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-[#0F2942] dark:bg-slate-800 text-white font-mono text-[10.5px] font-extrabold tracking-wide shadow-2xs">
                                {r.plate}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold ${
                                  r.requesterType === 'operations'
                                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800'
                                    : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800'
                                }`}
                              >
                                {r.requesterType === 'operations'
                                  ? isAr ? 'العمليات' : 'Ops'
                                  : isAr ? 'الجمهور' : 'Public'}
                              </span>
                            </div>
                            <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shadow-2xs ${badge.cls}`}>
                              {isAr ? badge.ar : badge.en}
                            </span>
                            {typeof r.rating === 'number' && r.rating > 0 && (
                              <span
                                title={r.ratingComment || `${r.rating}/5`}
                                className="shrink-0 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700 text-[10px] font-black tabular-nums"
                              >
                                <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                {r.rating}/5
                              </span>
                            )}
                          </div>

                          {/* Row 2: Service Icon + Name + Amount */}
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0">
                                {r.serviceKey === 'towing' ? (
                                  <Icon3DTowingTruck className="w-6 h-6" />
                                ) : (
                                  <Wrench className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-[#0F2942] dark:text-white truncate">
                                  {isAr ? r.serviceLabelAr : r.serviceLabel}
                                </div>
                                <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                                  <User className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{r.customerName}</span>
                                </div>
                              </div>
                            </div>
                            <div className="text-end shrink-0">
                              <div className="font-mono text-xs font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {r.totalAed > 0 ? `AED ${r.totalAed.toFixed(2)}` : isAr ? 'أمر عمليات' : 'Ops Order'}
                              </div>
                              {r.totalAed > 0 && (
                                <div className="text-[9.5px] font-bold text-slate-400 truncate max-w-[100px]">
                                  {r.paymentMethod}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Row 3: Compact 6-Stage Mini Stepper */}
                          {r.status !== 'rejected' ? (
                            <div className="space-y-1">
                              <div className="grid grid-cols-6 gap-1">
                                {SIX_STAGES.map((st, idx) => {
                                  const done = stepIdx > idx;
                                  const current = stepIdx === idx;
                                  return (
                                    <div key={st.key} className="space-y-1">
                                      <div
                                        className={`h-1.5 rounded-full transition-all ${
                                          current
                                            ? `${accent.bar} animate-pulse`
                                            : done
                                              ? 'bg-emerald-500'
                                              : 'bg-slate-200 dark:bg-slate-700'
                                        }`}
                                      />
                                      <div
                                        className={`text-[8.5px] font-extrabold text-center truncate ${
                                          current
                                            ? accent.text
                                            : done
                                              ? 'text-emerald-600 dark:text-emerald-400'
                                              : 'text-slate-400 dark:text-slate-500'
                                        }`}
                                      >
                                        {isAr ? st.ar : st.en}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <div className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-[10px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {r.rejectionReason || (isAr ? 'مرفوض من مدير السحب' : 'Declined by Towing Manager')}
                              </span>
                            </div>
                          )}

                          {/* Row 4: Pickup / Dropoff & Assigned Unit Chips */}
                          <div className="space-y-1.5 text-[10.5px]">
                            <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                              <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                              <div className="min-w-0 leading-snug">
                                <div className="font-semibold truncate">{r.pickupAddress}</div>
                                {r.dropoffAddress && (
                                  <div className="text-[10px] text-slate-400 truncate">
                                    → {r.dropoffAddress}
                                  </div>
                                )}
                              </div>
                            </div>
                            {r.assignedTruckId && (
                              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200/80 dark:border-sky-800 text-[10px] font-extrabold text-[#0054A6] dark:text-sky-300">
                                <Truck className="w-3 h-3 shrink-0" />
                                <span>{r.assignedTruckId}</span>
                                {r.assignedDriverName && <span className="font-semibold">· {r.assignedDriverName}</span>}
                                {r.etaMin ? <span className="font-mono text-amber-600 dark:text-amber-400">· ETA {r.etaMin}m</span> : null}
                              </div>
                            )}
                          </div>

                          {/* Row 5: Footer Timestamp + Quick Actions */}
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px]">
                            <span className="inline-flex items-center gap-1 font-mono text-slate-400 tabular-nums">
                              <Clock className="w-3 h-3" />
                              <span>{formatUaeDateTime(r.createdAt)}</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="font-sans font-bold text-slate-500">{formatRelativeTime(r.createdAt, isAr)}</span>
                            </span>
                            <div className="inline-flex items-center gap-1.5 shrink-0">
                              <a
                                href={`https://www.google.com/maps/dir/?api=1&destination=${r.pickupLat},${r.pickupLng}`}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                title={pickLang(lang, { en: 'Open in Google Maps', ar: 'خرائط جوجل' })}
                                className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0054A6] text-slate-600 dark:text-slate-300 flex items-center justify-center"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedId(r.id);
                                  setRequestModalOpen(true);
                                }}
                                className="h-7 px-2.5 rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white font-extrabold text-[10px] cursor-pointer shadow-2xs"
                              >
                                {pickLang(lang, { en: 'Details', ar: 'التفاصيل' })}
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>
          </section>

          {/* RIGHT: Compact Live Google Maps + Always-Visible Selected Request Action Panel */}
          <section className="lg:col-span-7 flex flex-col gap-2.5 min-h-0 lg:h-full">
            <div className="shrink-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                  <span className="text-xs font-extrabold">
                    {pickLang(lang, {
                      en: 'Live Towing Pickup & Recovery Fleet Map (Google Maps)',
                      ar: 'خريطة مواقع السحب وأسطول الونش المباشرة',
                    })}
                  </span>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-[10.5px] font-extrabold">
                  <button
                    type="button"
                    onClick={() => setMapStyle('streets')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      mapStyle === 'streets' ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    {pickLang(lang, { en: 'Map', ar: 'خريطة' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapStyle('satellite')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      mapStyle === 'satellite' ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    {pickLang(lang, { en: 'Satellite', ar: 'قمر صناعي' })}
                  </button>
                </div>
              </div>
              <div ref={mapContainerRef} className="w-full h-[185px] sm:h-[205px] z-0" />
            </div>

            {selectedReq ? (
              <motion.div
                key={selectedReq.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col"
              >
                <div className="shrink-0 px-4 py-2.5 bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black">{selectedReq.id}</span>
                        <span className="px-2 py-0.5 rounded-md bg-white/20 font-mono text-[11px] font-extrabold">
                          {selectedReq.plate}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-sky-100">
                        {isAr ? selectedReq.serviceLabelAr : selectedReq.serviceLabel} · {selectedReq.customerName}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${selectedReq.pickupLat},${selectedReq.pickupLng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, { en: 'Navigate', ar: 'الملاحة' })}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setRequestModalOpen(true)}
                      className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, { en: 'Open Full View', ar: 'فتح النافذة' })}</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-3.5 space-y-2.5">
                  {/* 6-Stage Animated Stepper */}
                  {renderSixStageStepper(selectedReq)}

                  {/* Stage 1 & 2: Approve / Assign Truck */}
                  {(selectedReq.status === 'submitted' || selectedReq.status === 'approved') && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {fleet.map((truck) => {
                          const chosen = selectedTruckId === truck.id;
                          const avail = truck.status === 'available';
                          return (
                            <button
                              key={truck.id}
                              type="button"
                              onClick={() => setSelectedTruckId(truck.id)}
                              className={`text-start p-3 rounded-xl border transition-all cursor-pointer space-y-1 ${
                                chosen
                                  ? 'bg-[#0054A6]/10 border-[#0054A6] ring-2 ring-[#0054A6]/20'
                                  : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-[11px] font-black text-[#0054A6] dark:text-sky-400">{truck.id}</span>
                                <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold ${avail ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                                  {avail ? (isAr ? 'متاح' : 'Ready') : isAr ? 'مشغول' : 'Busy'}
                                </span>
                              </div>
                              <div className="text-[11px] font-extrabold leading-snug">{isAr ? truck.nameAr : truck.name}</div>
                              <div className="text-[10px] text-slate-500">{isAr ? truck.driverNameAr : truck.driverName}</div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {[8, 12, 15, 20, 30].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setEtaMin(m)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                              etaMin === m ? 'bg-[#0054A6] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            ETA {m}{isAr ? 'د' : 'm'}
                          </button>
                        ))}
                        <input
                          type="text"
                          value={dispatchNote}
                          onChange={(e) => setDispatchNote(e.target.value)}
                          placeholder={pickLang(lang, { en: 'Dispatch note (optional)...', ar: 'ملاحظة التوجيه (اختياري)...' })}
                          className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {selectedReq.status === 'submitted' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApproveOnly()}
                            className="min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{pickLang(lang, { en: '2. Approve Only', ar: '2. اعتماد فقط' })}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAssignTruck()}
                          className="flex-1 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
                        >
                          <Truck className="w-4 h-4" />
                          <span>
                            {pickLang(lang, {
                              en: `3. Assign ${selectedTruckId} & Dispatch (ETA ${etaMin}m)`,
                              ar: `3. إسناد وتوجيه ${selectedTruckId} (${etaMin} د)`,
                            })}
                          </span>
                        </button>
                        {!rejectMode ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setRejectMode(true)}
                            className="min-h-[44px] px-3.5 rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 text-xs font-extrabold cursor-pointer"
                          >
                            {pickLang(lang, { en: 'Decline', ar: 'رفض' })}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleStatusUpdate(selectedReq.id, 'rejected', rejectReason || 'Declined by Towing Manager')}
                            className="min-h-[44px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                          >
                            {pickLang(lang, { en: 'Confirm Decline', ar: 'تأكيد الرفض' })}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Stages 4, 5, 6: Arrived -> In Action -> Closed */}
                  {['assigned', 'arrived', 'in_action'].includes(selectedReq.status) && (
                    <div className="space-y-3">
                      <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-extrabold text-[#0054A6] dark:text-sky-300">
                            {selectedReq.assignedTruckId} · {selectedReq.assignedTruckName}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            {pickLang(lang, { en: 'Driver:', ar: 'السائق:' })} <b>{selectedReq.assignedDriverName}</b> · ETA {selectedReq.etaMin ?? 12}m
                          </div>
                        </div>
                        {selectedReq.assignedDriverPhone && (
                          <a
                            href={`tel:${selectedReq.assignedDriverPhone}`}
                            className="px-3 py-1.5 rounded-xl bg-[#0054A6] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>{selectedReq.assignedDriverPhone}</span>
                          </a>
                        )}
                      </div>

                      <input
                        type="text"
                        value={actionSummary}
                        onChange={(e) => setActionSummary(e.target.value)}
                        placeholder={pickLang(lang, {
                          en: 'On-site action / closure note (e.g., Vehicle loaded safely & delivered)...',
                          ar: 'ملاحظة الإجراء / الإغلاق (مثال: تم تحميل المركبة ونقلها بنجاح)...',
                        })}
                        className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          disabled={busy || selectedReq.status === 'arrived'}
                          onClick={() => void handleStatusUpdate(selectedReq.id, 'arrived')}
                          className={`min-h-[42px] px-3 rounded-xl text-xs font-extrabold cursor-pointer ${
                            selectedReq.status === 'arrived'
                              ? 'bg-teal-600 text-white'
                              : 'bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                          }`}
                        >
                          4. {pickLang(lang, { en: 'Arrived', ar: 'وصول' })}
                        </button>
                        <button
                          type="button"
                          disabled={busy || selectedReq.status === 'in_action'}
                          onClick={() => void handleStatusUpdate(selectedReq.id, 'in_action')}
                          className={`min-h-[42px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                            selectedReq.status === 'in_action'
                              ? 'bg-violet-600 text-white'
                              : 'bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800'
                          }`}
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>5. {pickLang(lang, { en: 'In Action', ar: 'إجراء' })}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleStatusUpdate(selectedReq.id, 'closed')}
                          className="min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                        >
                          6. {pickLang(lang, { en: 'Close & Free Truck', ar: 'إغلاق وتحرير' })}
                        </button>
                      </div>
                    </div>
                  )}

                  {(selectedReq.status === 'closed' || selectedReq.status === 'rejected') && (
                    <div className="space-y-2">
                      <div
                        className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                          selectedReq.status === 'closed'
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                        }`}
                      >
                        {selectedReq.status === 'closed' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                        <span>
                          {selectedReq.status === 'closed'
                            ? pickLang(lang, {
                                en: `Closed & completed via ${selectedReq.assignedTruckName || 'SAAED Recovery'}.${selectedReq.actionSummary ? ` Note: ${selectedReq.actionSummary}` : ''}`,
                                ar: `تم الإغلاق بنجاح عبر ${selectedReq.assignedTruckName || 'ونش ساعد'}.`,
                              })
                            : pickLang(lang, {
                                en: `Declined${selectedReq.rejectionReason ? `: ${selectedReq.rejectionReason}` : ''}.`,
                                ar: `تم الرفض${selectedReq.rejectionReason ? `: ${selectedReq.rejectionReason}` : ''}.`,
                              })}
                        </span>
                      </div>

                      {selectedReq.status === 'closed' && (
                        <div className="p-3 rounded-xl border border-amber-200/90 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="space-y-0.5 min-w-0">
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                              {pickLang(lang, { en: 'Customer Rating', ar: 'تقييم العميل' })}
                            </div>
                            {selectedReq.rating ? (
                              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                                {selectedReq.ratingComment || pickLang(lang, { en: 'Service rated by customer', ar: 'تم التقييم من قبل العميل' })}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-500">
                                {pickLang(lang, { en: 'Awaiting customer rating', ar: 'بانتظار تقييم العميل' })}
                              </div>
                            )}
                          </div>
                          {selectedReq.rating ? (
                            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-700 shrink-0">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${s <= (selectedReq.rating || 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'}`}
                                />
                              ))}
                              <span className="ms-1 font-mono text-[11px] font-black text-amber-700 dark:text-amber-300">
                                {selectedReq.rating}/5
                              </span>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-8 text-center text-slate-500">
                <Truck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <div className="text-sm font-extrabold">
                  {pickLang(lang, { en: 'Select a support request to handle', ar: 'اختر طلب دعم للتعامل معه' })}
                </div>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Focused Full-View Request Modal */}
      {requestModalOpen &&
        selectedReq &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[1480] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setRequestModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
              dir={isRtl ? 'rtl' : 'ltr'}
              className="w-full max-w-2xl max-h-[90dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-5 py-3.5 bg-gradient-to-r from-[#0B233C] via-[#0054A6] to-[#0284C7] text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <PlayCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black">{selectedReq.id}</span>
                      <span className="px-2 py-0.5 rounded-md bg-white/20 font-mono text-[11px] font-extrabold">
                        {selectedReq.plate}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-sky-100 truncate">
                      {isAr ? selectedReq.serviceLabelAr : selectedReq.serviceLabel} · {selectedReq.customerName}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRequestModalOpen(false)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 overflow-y-auto space-y-4">
                {renderSixStageStepper(selectedReq)}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      {pickLang(lang, { en: 'Pickup & Destination', ar: 'موقع الاستلام والوجهة' })}
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                      <span>{selectedReq.pickupAddress}</span>
                    </div>
                    {selectedReq.dropoffAddress && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 ps-5">
                        → {selectedReq.dropoffAddress}
                      </div>
                    )}
                    <div className="font-mono text-[10px] text-slate-400 ps-5">
                      {selectedReq.pickupLat.toFixed(5)}, {selectedReq.pickupLng.toFixed(5)}
                    </div>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${selectedReq.pickupLat},${selectedReq.pickupLng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0054A6] dark:text-sky-400 hover:underline pt-1 ps-5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, { en: 'Navigate in Google Maps', ar: 'الملاحة عبر خرائط جوجل' })}</span>
                    </a>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      {selectedReq.requesterType === 'operations'
                        ? pickLang(lang, { en: 'Operations Support Order', ar: 'طلب دعم من العمليات' })
                        : pickLang(lang, { en: 'Payment Summary', ar: 'ملخص الدفع' })}
                    </div>
                    <div className="text-xl font-black font-mono text-emerald-800 dark:text-emerald-300 tabular-nums">
                      {selectedReq.totalAed > 0 ? `AED ${selectedReq.totalAed.toFixed(2)}` : isAr ? 'أمر عمليات' : 'Ops Order'}
                    </div>
                    {selectedReq.totalAed > 0 && (
                      <div className="text-[10.5px] font-mono text-slate-600 dark:text-slate-300 space-y-0.5">
                        <div>
                          {pickLang(lang, { en: 'Subtotal', ar: 'المبلغ' })}: AED {selectedReq.subtotalAed.toFixed(2)} · {pickLang(lang, { en: 'VAT', ar: 'الضريبة' })}: AED {selectedReq.vatAed.toFixed(2)}
                        </div>
                        <div className="font-sans font-bold">
                          {selectedReq.paymentMethod} · <span className="font-mono">{selectedReq.paymentReference}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Vehicle, Customer & Assigned Truck Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      {pickLang(lang, { en: 'Requester & Vehicle', ar: 'العميل والمركبة' })}
                    </div>
                    <div className="font-extrabold text-slate-900 dark:text-white">{selectedReq.customerName}</div>
                    <div className="font-mono text-[11px] font-bold text-[#0054A6] dark:text-sky-300">{selectedReq.plate}</div>
                    <div className="text-[10.5px] text-slate-500">
                      {pickLang(lang, { en: 'Created:', ar: 'تاريخ الطلب:' })} {formatUaeDateTime(selectedReq.createdAt)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0054A6] dark:text-sky-400">
                      {pickLang(lang, { en: 'Assigned Recovery Unit', ar: 'وحدة السحب المسندة' })}
                    </div>
                    {selectedReq.assignedTruckId ? (
                      <>
                        <div className="font-extrabold text-slate-900 dark:text-white">
                          {selectedReq.assignedTruckId} · {selectedReq.assignedTruckName}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {selectedReq.assignedDriverName} {selectedReq.etaMin ? `· ETA ${selectedReq.etaMin}m` : ''}
                        </div>
                        {selectedReq.assignedDriverPhone && (
                          <a href={`tel:${selectedReq.assignedDriverPhone}`} className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0054A6] dark:text-sky-400">
                            <Phone className="w-3 h-3" />
                            <span>{selectedReq.assignedDriverPhone}</span>
                          </a>
                        )}
                      </>
                    ) : (
                      <div className="text-[11px] font-semibold text-slate-500">
                        {pickLang(lang, { en: 'Not assigned yet', ar: 'لم يتم الإسناد بعد' })}
                      </div>
                    )}
                  </div>
                </div>

                {(selectedReq.notes || selectedReq.dispatchNote || selectedReq.actionSummary) && (
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
                    {selectedReq.notes && (
                      <div>
                        <span className="font-extrabold text-slate-700 dark:text-slate-200">{pickLang(lang, { en: 'Customer Notes:', ar: 'ملاحظات العميل:' })}</span>{' '}
                        <span className="text-slate-600 dark:text-slate-300">{selectedReq.notes}</span>
                      </div>
                    )}
                    {selectedReq.dispatchNote && (
                      <div>
                        <span className="font-extrabold text-slate-700 dark:text-slate-200">{pickLang(lang, { en: 'Dispatch Note:', ar: 'ملاحظة التوجيه:' })}</span>{' '}
                        <span className="text-slate-600 dark:text-slate-300">{selectedReq.dispatchNote}</span>
                      </div>
                    )}
                    {selectedReq.actionSummary && (
                      <div>
                        <span className="font-extrabold text-slate-700 dark:text-slate-200">{pickLang(lang, { en: 'Action Summary:', ar: 'ملخص الإجراء:' })}</span>{' '}
                        <span className="text-slate-600 dark:text-slate-300">{selectedReq.actionSummary}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setRequestModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#0054A6] text-white text-xs font-extrabold cursor-pointer"
                  >
                    {pickLang(lang, { en: 'Continue in Dispatch Console', ar: 'متابعة في لوحة التوجيه' })}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>,
          document.body
        )}
    </div>
  );
}
