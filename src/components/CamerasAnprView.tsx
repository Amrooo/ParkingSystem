import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  Camera,
  Car,
  CheckCircle2,
  ChevronDown,
  Database,
  Grid,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Maximize2,
  Palette,
  Play,
  Plus,
  Radio,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import type { CameraUnit, ParkingHubState } from '../types/parkingHub';
import { ConnectionStatusLabel, ResilientImage } from './StatusText';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import {
  PatrolRobotSvgIcon,
  PatrolVehicleSvgIcon,
  UaeLicensePlate,
} from './UaePlateAndDossier';
import { VehiclesRegistryGrid } from './VehiclesRegistryGrid';
import { AnprTeachPanel } from './AnprTeachPanel';
import { PatrolAnprIntegrationView } from './PatrolAnprIntegrationView';
import { anprCameraFeedA, resolveMediaUrl, robotPatrolFeed } from '../assets/media';
import { authFetch } from '../utils/authClient';

interface VehicleCvCandidate {
  id: string;
  make: string;
  model: string;
  fullName: string;
  bodyType: string;
  confidence: number;
  isCustom?: boolean;
}

interface VehicleCvResult {
  vehicleDetected: boolean;
  sceneType: 'vehicle_photo' | 'plate_closeup' | 'uncertain';
  make: string;
  model: string;
  fullName: string;
  bodyType: string;
  bodyConfidence: number;
  color: string;
  colorConfidence: number;
  modelConfidence: number;
  topCandidates: VehicleCvCandidate[];
  catalogSize: number;
  customModelsCount: number;
  engine: string;
  tokenCost: 0;
  latencyMs: number;
}

interface VisionAnprResult {
  detected: boolean;
  emirateCode: string;
  emirateName: string;
  plateCode: string;
  plateNumber: string;
  formattedPlate: string;
  plateCategory: string;
  vehicleMakeModel: string;
  vehicleBodyType?: string;
  vehicleColor?: string;
  capturedPhotoUrl?: string;
  vehicleCv?: VehicleCvResult;
  confidence: number;
  arabicTextDetected: string;
  reasoning: string;
  latencyMs: number;
}

interface VehicleCatalogEntry {
  id: string;
  make: string;
  model: string;
  bodyType: string;
  isCustom?: boolean;
}

interface VehicleCatalogSummary {
  totalModels: number;
  builtinCount: number;
  customCount: number;
  makes: string[];
  bodyTypes: string[];
  customModels: VehicleCatalogEntry[];
  allModels: VehicleCatalogEntry[];
  engine: string;
  tokenCost: 0;
}

interface CamerasAnprViewProps {
  state: ParkingHubState;
  lang?: Language;
  onCameraAction: (payload: {
    cameraId: string;
    action: 'capture_frame' | 'toggle_anpr' | 'recover';
    spaceId?: string;
    plateOverride?: string;
  }) => Promise<void>;
  onIngestAnpr: (payload: {
    plate: string;
    confidence: number;
    sourceType: 'Camera' | 'Robot' | 'Mobile Vehicle';
    sourceId: string;
    zoneId: string;
    spaceId: string;
    vehicleType?: string;
    imageUrl?: string;
  }) => Promise<void>;
  onRefreshState?: () => Promise<void>;
}

export function CamerasAnprView({
  state,
  lang = 'en',
  onCameraAction,
  onIngestAnpr,
  onRefreshState,
}: CamerasAnprViewProps) {
  const [ledgerMode, setLedgerMode] = useState<'vehicles' | 'teach'>('vehicles');
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';

  const [viewMode, setViewMode] = useState<
    'merged_wall' | 'camera_cards' | 'spotlight' | 'site_vms' | 'patrol_anpr'
  >('merged_wall');
  const [selectedCamId, setSelectedCamId] = useState(state.cameras[0]?.id || 'CAM-A01');
  const [targetSpaceId, setTargetSpaceId] = useState(state.spaces[0]?.id || 'A03');
  const [plateInput, setPlateInput] = useState('RAK M 88041');
  const [busy, setBusy] = useState(false);

  // Per-parking-area Site Cameras (VMS) & Live Stream HUD state (merged from GIS Areas)
  const [selectedZoneForCameras, setSelectedZoneForCameras] = useState<string>(
    state.zones[0]?.id || ''
  );
  const [showAddCamForm, setShowAddCamForm] = useState(false);
  const [camName, setCamName] = useState('');
  const [camKind, setCamKind] = useState<CameraUnit['kind']>('Fixed ANPR');
  const [camProtocol, setCamProtocol] = useState<'RTSP' | 'HLS' | 'WebRTC' | 'HTTP-MJPEG'>('RTSP');
  const [camStreamUrl, setCamStreamUrl] = useState('');
  const [camVendor, setCamVendor] = useState('Axis / Hikvision VMS');
  const [camResolution, setCamResolution] = useState('3840x2160 (4K)');
  const [camAnprEnabled, setCamAnprEnabled] = useState(true);
  const [liveStreamCam, setLiveStreamCam] = useState<CameraUnit | null>(null);
  const [vmsBusyId, setVmsBusyId] = useState<string | null>(null);
  const [vmsBanner, setVmsBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Built-in UAE ANPR + Neural Vehicle CV Scanner state
  const [scannerTab, setScannerTab] = useState<'vision' | 'models' | 'manual'>('vision');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadedBase64, setUploadedBase64] = useState<string | null>(null);
  const [uploadedMime, setUploadedMime] = useState<string>('image/jpeg');
  const [scanningVision, setScanningVision] = useState(false);
  const [visionResult, setVisionResult] = useState<VisionAnprResult | null>(null);
  const [visionError, setVisionError] = useState<string | null>(null);
  const [visionRecorded, setVisionRecorded] = useState(false);
  const [autoVerifyRms, setAutoVerifyRms] = useState<boolean>(true);
  const [togglingAutoVerify, setTogglingAutoVerify] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Built-in Car Models Catalog & Local Trainer state
  const [catalogSummary, setCatalogSummary] = useState<VehicleCatalogSummary | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogMakeFilter, setCatalogMakeFilter] = useState('ALL');
  const [trainMake, setTrainMake] = useState('');
  const [trainModel, setTrainModel] = useState('');
  const [trainBodyType, setTrainBodyType] = useState('SUV / 4x4');
  const [trainPhotoBase64, setTrainPhotoBase64] = useState<string | null>(null);
  const [trainPhotoMime, setTrainPhotoMime] = useState<string>('image/jpeg');
  const [trainPhotoPreview, setTrainPhotoPreview] = useState<string | null>(null);
  const [trainingModel, setTrainingModel] = useState(false);
  const [trainMessage, setTrainMessage] = useState<string | null>(null);
  const [trainError, setTrainError] = useState<string | null>(null);
  const trainFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadVehicleCatalog = async () => {
    try {
      const res = await fetch('/api/anpr/vehicle-catalog');
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) {
          setCatalogSummary(data as VehicleCatalogSummary);
        }
      }
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/anpr/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.autoVerifyRmsPhotos === 'boolean') {
          setAutoVerifyRms(d.autoVerifyRmsPhotos);
        }
      })
      .catch(() => {});
    fetch('/api/anpr/vehicle-catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.ok) {
          setCatalogSummary(d as VehicleCatalogSummary);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (state.cameras.length > 0 && !state.cameras.some((c) => c.id === selectedCamId)) {
      setSelectedCamId(state.cameras[0].id);
    }
    if (state.spaces.length > 0 && !state.spaces.some((s) => s.id === targetSpaceId)) {
      setTargetSpaceId(state.spaces[0].id);
    }
    if (state.zones.length > 0 && !state.zones.some((z) => z.id === selectedZoneForCameras)) {
      setSelectedZoneForCameras(state.zones[0].id);
    }
  }, [state.cameras, state.spaces, state.zones, selectedCamId, targetSpaceId, selectedZoneForCameras]);

  const activeZoneId = selectedZoneForCameras || state.zones[0]?.id || '';
  const activeZone = state.zones.find((z) => z.id === activeZoneId) || state.zones[0];
  const zoneCameras = useMemo(
    () => state.cameras.filter((c) => c.zoneId === activeZoneId),
    [state.cameras, activeZoneId]
  );

  const handleAddSiteCamera = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeZoneId) return;
    setVmsBusyId('add-cam');
    setVmsBanner(null);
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
      if (onRefreshState) {
        await onRefreshState();
      }
      setVmsBanner({
        tone: 'ok',
        text: isAr
          ? `تم ربط الكاميرا "${json.camera.name}" بالبث المباشر داخل ${activeZone?.name}.`
          : `Integrated camera "${json.camera.name}" (${json.camera.streamProtocol}) into ${activeZone?.name}.`,
      });
    } catch (err) {
      setVmsBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to integrate camera',
      });
    } finally {
      setVmsBusyId(null);
    }
  };

  const handleDeleteCamera = async (camId: string) => {
    setVmsBusyId(`del-${camId}`);
    try {
      await authFetch(`/api/hub/cameras/${encodeURIComponent(camId)}`, { method: 'DELETE' });
      if (onRefreshState) {
        await onRefreshState();
      }
    } finally {
      setVmsBusyId(null);
    }
  };

  const selectedCam =
    state.cameras.find((c) => c.id === selectedCamId) || state.cameras[0];

  const [updatingCamStatusId, setUpdatingCamStatusId] = useState<string | null>(null);

  const handleSetCameraStatus = async (
    cameraId: string,
    status: 'online' | 'maintenance' | 'offline'
  ) => {
    setUpdatingCamStatusId(cameraId);
    try {
      const res = await authFetch(`/api/hub/cameras/${encodeURIComponent(cameraId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok && onRefreshState) {
        await onRefreshState();
      }
    } finally {
      setUpdatingCamStatusId(null);
    }
  };

  const handleToggleAutoVerifyRms = async () => {
    const next = !autoVerifyRms;
    setTogglingAutoVerify(true);
    try {
      const res = await fetch('/api/anpr/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoVerifyRmsPhotos: next }),
      });
      if (res.ok) {
        const data = await res.json();
        setAutoVerifyRms(Boolean(data.autoVerifyRmsPhotos));
      }
    } finally {
      setTogglingAutoVerify(false);
    }
  };

  const runVisionRecognition = async (payload: {
    imageBase64?: string;
    mimeType?: string;
    imageUrl?: string;
    cameraId?: string;
    previewDisplayUrl?: string;
  }) => {
    setScanningVision(true);
    setVisionError(null);
    setVisionRecorded(false);
    if (payload.previewDisplayUrl) {
      setPreviewUrl(payload.previewDisplayUrl);
    }
    try {
      const res = await fetch('/api/anpr/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: payload.imageBase64,
          mimeType: payload.mimeType,
          imageUrl: payload.imageUrl,
          cameraId: payload.cameraId,
          ingestIntoHub: false,
          persistPhoto: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `ANPR vision failed (HTTP ${res.status})`);
      }
      const rec = data.recognition as VisionAnprResult;
      setVisionResult(rec);
      if (rec.detected && rec.formattedPlate) {
        setPlateInput(rec.formattedPlate);
      }
    } catch (err) {
      setVisionResult(null);
      setVisionError(err instanceof Error ? err.message : 'Plate & vehicle recognition failed');
    } finally {
      setScanningVision(false);
    }
  };

  const handleSelectPhotoFile = (file?: File | null) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setVisionError(
        isAr
          ? 'يرجى رفع صورة بصيغة JPG أو PNG أو WebP.'
          : 'Please upload a JPEG, PNG, or WebP image.'
      );
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setVisionError(
        isAr ? 'الحد الأقصى لحجم الصورة 8 ميجابايت.' : 'Image exceeds the 8 MB maximum size limit.'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      setUploadedBase64(dataUrl);
      setUploadedMime(file.type || 'image/jpeg');
      void runVisionRecognition({
        imageBase64: dataUrl,
        mimeType: file.type || 'image/jpeg',
        previewDisplayUrl: dataUrl,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSelectTrainPhoto = (file?: File | null) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setTrainError(
        isAr ? 'يرجى اختيار صورة JPG أو PNG أو WebP.' : 'Please choose a JPEG, PNG, or WebP image.'
      );
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setTrainError(
        isAr ? 'الحد الأقصى لحجم الصورة 8 ميجابايت.' : 'Reference photo exceeds 8 MB.'
      );
      return;
    }
    setTrainError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setTrainPhotoBase64(dataUrl);
      setTrainPhotoMime(file.type || 'image/jpeg');
      setTrainPhotoPreview(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleTrainCustomModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trainMake.trim() || !trainModel.trim()) {
      setTrainError(
        isAr ? 'يرجى إدخال الشركة المصنعة والطراز.' : 'Please enter both vehicle make and model.'
      );
      return;
    }
    setTrainingModel(true);
    setTrainError(null);
    setTrainMessage(null);
    try {
      const res = await fetch('/api/anpr/train-vehicle-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          make: trainMake.trim(),
          model: trainModel.trim(),
          bodyType: trainBodyType,
          imageBase64: trainPhotoBase64 || undefined,
          mimeType: trainPhotoBase64 ? trainPhotoMime : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Training failed (HTTP ${res.status})`);
      }
      if (data.catalog) {
        setCatalogSummary(data.catalog as VehicleCatalogSummary);
      } else {
        await loadVehicleCatalog();
      }
      setTrainMessage(
        isAr
          ? `تم تدريب وحفظ ${trainMake.trim()} ${trainModel.trim()} محلياً (${data.usedPhoto ? 'صورة + نص' : 'وصف نصي'}).`
          : `Trained & saved ${trainMake.trim()} ${trainModel.trim()} locally (${data.usedPhoto ? 'photo + text prototype' : 'text prototype'}).`
      );
      setTrainMake('');
      setTrainModel('');
      setTrainPhotoBase64(null);
      setTrainPhotoPreview(null);
    } catch (err) {
      setTrainError(err instanceof Error ? err.message : 'Failed to train vehicle model');
    } finally {
      setTrainingModel(false);
    }
  };

  const handleRecordVisionRead = async () => {
    if (!visionResult) return;
    const plateToRecord =
      visionResult.detected && visionResult.formattedPlate
        ? visionResult.formattedPlate
        : plateInput.trim().toUpperCase();
    if (!plateToRecord) return;

    const space = state.spaces.find((s) => s.id === targetSpaceId) || state.spaces[0];
    if (!space) return;

    const cv = visionResult.vehicleCv;
    const vehicleTypeParts: string[] = [];
    if (cv?.vehicleDetected && cv.fullName && cv.fullName !== 'Unknown') {
      vehicleTypeParts.push(cv.fullName);
      if (cv.color && cv.color !== 'Unknown') {
        vehicleTypeParts.push(cv.color);
      }
      if (cv.bodyType && cv.bodyType !== 'Unknown') {
        vehicleTypeParts.push(cv.bodyType);
      }
    } else if (visionResult.vehicleMakeModel && visionResult.vehicleMakeModel !== 'Unknown') {
      vehicleTypeParts.push(visionResult.vehicleMakeModel);
    }
    if (visionResult.emirateCode && visionResult.emirateCode !== 'UNKNOWN') {
      vehicleTypeParts.push(`UAE (${visionResult.emirateCode})`);
    }
    const resolvedVehicleType = vehicleTypeParts.length > 0 ? vehicleTypeParts.join(' · ') : undefined;

    const safeCapturedUrl =
      visionResult.capturedPhotoUrl ||
      (previewUrl && (previewUrl.startsWith('/assets/') || previewUrl.startsWith('https://'))
        ? previewUrl
        : undefined);

    setBusy(true);
    try {
      await onIngestAnpr({
        plate: plateToRecord,
        confidence: visionResult.detected
          ? visionResult.confidence
          : cv?.modelConfidence || 0.85,
        sourceType: selectedCam?.kind === 'Vehicle-Mounted' ? 'Mobile Vehicle' : 'Camera',
        sourceId: selectedCam?.id || 'PMS-LOCAL-CV',
        zoneId: space.zoneId,
        spaceId: space.id,
        vehicleType: resolvedVehicleType,
        imageUrl: safeCapturedUrl,
      });
      setVisionRecorded(true);
    } finally {
      setBusy(false);
    }
  };

  const handleRunAnprTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCam || !plateInput.trim()) return;
    setBusy(true);
    try {
      const space = state.spaces.find((s) => s.id === targetSpaceId) || state.spaces[0];
      await onIngestAnpr({
        plate: plateInput.trim().toUpperCase(),
        confidence: 0.982,
        sourceType: selectedCam.kind === 'Vehicle-Mounted' ? 'Mobile Vehicle' : 'Camera',
        sourceId: selectedCam.id,
        zoneId: space.zoneId,
        spaceId: space.id,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Benchmarks & VMS Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-rose-300/80 via-white/90 to-sky-300/65 dark:from-rose-500/45 dark:via-slate-700/80 dark:to-sky-500/40 shadow-2xs">
          <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {t.camExactMatchTitle}
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#E11D48] dark:text-rose-400">
              {state.analytics.anprExactMatchRate.toFixed(2)}%
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {state.analytics.anprRawCorrect} / {state.analytics.anprTotalReads} {t.camUncorrectedReads}
            </div>
          </div>
        </div>

        <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/80 via-white/90 to-indigo-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-indigo-500/40 shadow-2xs">
          <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {t.camStreamsTitle}
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#0054A6] dark:text-sky-400">
              {state.cameras.filter((c) => c.status === 'online').length} / {state.cameras.length}
            </div>
            <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
              {state.cameras.filter((c) => c.status !== 'online').length} {t.camDegradedCount}
            </div>
          </div>
        </div>

        <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-300/80 via-white/90 to-teal-300/65 dark:from-emerald-500/45 dark:via-slate-700/80 dark:to-teal-500/40 shadow-2xs">
          <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {t.camMergedSourcesTitle}
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {state.cameras.length + state.robots.length} {t.camFeedsUnit}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t.camMergedSourcesSub}
            </div>
          </div>
        </div>

        <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-white/90 to-slate-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-slate-600/50 shadow-2xs">
          <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {t.camWebhookTitle}
            </div>
            <div className="mt-1.5 text-xs font-mono font-bold text-[#0054A6] dark:text-sky-400 truncate">
              POST /api/hub/ingest/anpr
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t.camWebhookSub}
            </div>
          </div>
        </div>
      </div>

      {/* Unified Camera & Robot Optical Matrix with View Switcher */}
      <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-teal-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-xs">
      <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Video className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
            <span>
              {state.cameras.length + state.robots.length} {t.camFeedsUnit} · RTSP / WebRTC
            </span>
          </div>

          {/* Layout Mode Switcher + Quick Site Camera Integration */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setViewMode('site_vms');
                setShowAddCamForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'ربط كاميرا موقع' : 'Integrate Site Camera'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <button
                onClick={() => setViewMode('merged_wall')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                  viewMode === 'merged_wall'
                    ? 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span>{t.camModeMerged}</span>
              </button>
              <button
                onClick={() => setViewMode('camera_cards')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                  viewMode === 'camera_cards'
                    ? 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{t.camModeCards}</span>
              </button>
              <button
                onClick={() => setViewMode('spotlight')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                  viewMode === 'spotlight'
                    ? 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{t.camModeSpotlight}</span>
              </button>
              <button
                onClick={() => setViewMode('site_vms')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                  viewMode === 'site_vms'
                    ? 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>{isAr ? 'كاميرات المواقع (VMS)' : 'Site Cameras (VMS)'}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                    viewMode === 'site_vms'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {state.cameras.length}
                </span>
              </button>
              <button
                onClick={() => setViewMode('patrol_anpr')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                  viewMode === 'patrol_anpr'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Car className="w-3.5 h-3.5" />
                <span>{isAr ? 'دورية ANPR + QR' : 'Patrol ANPR + QR'}</span>
              </button>
            </div>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {viewMode === 'patrol_anpr' && (
            <motion.div
              key="patrol-anpr-integration"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="p-4"
            >
              <PatrolAnprIntegrationView
                lang={lang}
                zones={state.zones}
                spaces={state.spaces}
                onRefreshState={onRefreshState}
              />
            </motion.div>
          )}
          {viewMode === 'merged_wall' && (
            <motion.div
              key="merged-wall-grid"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3"
            >
              {state.cameras.map((cam) => (
                <motion.div
                  key={cam.id}
                  whileHover={{ y: -2 }}
                  onClick={() => {
                    setSelectedCamId(cam.id);
                    setViewMode('spotlight');
                  }}
                  className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-slate-200/80 to-indigo-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-indigo-500/40 cursor-pointer shadow-xs"
                >
                <div className="group relative rounded-2xl overflow-hidden bg-slate-950 h-full">
                  <ResilientImage
                    src={resolveMediaUrl(cam.feedImage, anprCameraFeedA)}
                    alt={`${cam.id} ${cam.name}`}
                    className="w-full h-36 object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-10 left-1/3 w-16 h-6 border-2 border-emerald-400 bg-emerald-500/20 rounded-xs pointer-events-none flex items-end justify-center">
                    <span className="text-[8px] font-mono font-bold bg-emerald-600 text-white px-1">
                      ANPR LOCK
                    </span>
                  </div>
                  <div className="absolute top-2 start-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-mono font-bold text-white flex items-center gap-1">
                    {cam.kind === 'Vehicle-Mounted' ? (
                      <PatrolVehicleSvgIcon className="w-3.5 h-3.5" />
                    ) : (
                      <Camera className="w-3 h-3 text-sky-400" />
                    )}
                    <span>{cam.id}</span>
                  </div>
                  <div className="absolute top-2 end-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-emerald-400">
                    {cam.fps} fps
                  </div>
                  <div className="p-2.5 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {cam.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 truncate">
                        {cam.zoneId} · {cam.coveredSpaces.join(', ')}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <ConnectionStatusLabel status={cam.status} lang={lang} />
                    </div>
                  </div>
                </div>
                </motion.div>
              ))}

              {state.robots.map((robot) => (
                <motion.div
                  key={robot.id}
                  whileHover={{ y: -2 }}
                  className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-400/75 via-teal-300/75 to-sky-400/65 dark:from-emerald-500/50 dark:via-slate-700/80 dark:to-teal-500/45 shadow-xs"
                >
                <div className="group relative rounded-2xl overflow-hidden bg-slate-950 h-full">
                  <ResilientImage
                    src={resolveMediaUrl(robot.feedImage, robotPatrolFeed)}
                    alt={`${robot.id} ${robot.name}`}
                    className="w-full h-36 object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-2 start-2 px-2 py-0.5 rounded bg-emerald-950/85 text-[10px] font-mono font-bold text-emerald-300 flex items-center gap-1">
                    <PatrolRobotSvgIcon className="w-3.5 h-3.5" />
                    <span>{robot.id}</span>
                  </div>
                  <div className="absolute top-2 end-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                    {t.batLabel} {robot.battery1}%
                  </div>
                  <div className="p-2.5 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {robot.name}
                      </div>
                      <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                        {robot.zoneId} · {robot.gpsFix}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <ConnectionStatusLabel status={robot.status} lang={lang} />
                    </div>
                  </div>
                </div>
                </motion.div>
              ))}
            </motion.div>
          )}

          {viewMode === 'camera_cards' && (
            <motion.div
              key="camera-cards-grid"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-4"
            >
              {state.cameras.map((cam) => (
                <div
                  key={cam.id}
                  className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-slate-200/80 to-indigo-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-indigo-500/40"
                >
                <div className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900/95 h-full">
                  <div className="relative">
                    <ResilientImage
                      src={resolveMediaUrl(cam.feedImage, anprCameraFeedA)}
                      alt={`${cam.id} ${cam.name}`}
                      className="w-full h-44 object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center justify-between text-[11px] text-white font-mono">
                      <span>{cam.id}</span>
                      <span className="tabular-nums">
                        {cam.fps} fps · {cam.bitrateKbps} kbps
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {cam.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {cam.kind} · {cam.zoneId}
                        </div>
                      </div>
                      <ConnectionStatusLabel status={cam.status} lang={lang} />
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {t.coveredBays}: {cam.coveredSpaces.join(', ')}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setLiveStreamCam(cam)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{isAr ? 'بث مباشر' : 'Live Stream'}</span>
                      </button>

                      <button
                        onClick={() =>
                          onCameraAction({
                            cameraId: cam.id,
                            action: 'capture_frame',
                            spaceId: cam.coveredSpaces[0],
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{t.camCaptureBtn}</span>
                      </button>

                      <button
                        onClick={() =>
                          onCameraAction({
                            cameraId: cam.id,
                            action: 'toggle_anpr',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                      >
                        <ScanLine className="w-3.5 h-3.5" />
                        <span>{cam.anprEnabled ? t.camAnprOn : t.camAnprPaused}</span>
                      </button>

                      {cam.status !== 'online' && (
                        <button
                          onClick={() =>
                            onCameraAction({
                              cameraId: cam.id,
                              action: 'recover',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>{t.camCalibrateBtn}</span>
                        </button>
                      )}
                    </div>

                    {/* Quick Camera Status Switcher (UC-24) */}
                    <div className="flex items-center gap-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 me-auto">
                        {isAr ? 'حالة الكاميرا:' : 'Status:'}
                      </span>
                      {(
                        [
                          { id: 'online' as const, en: 'Online', ar: 'متصل' },
                          { id: 'maintenance' as const, en: 'Maintenance', ar: 'صيانة' },
                          { id: 'offline' as const, en: 'Offline', ar: 'غير متصل' },
                        ] as const
                      ).map((opt) => {
                        const isCur = cam.status === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={updatingCamStatusId === cam.id}
                            onClick={() => handleSetCameraStatus(cam.id, opt.id)}
                            className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                              isCur
                                ? opt.id === 'online'
                                  ? 'bg-emerald-600 text-white'
                                  : opt.id === 'maintenance'
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-rose-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {isAr ? opt.ar : opt.en}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                </div>
              ))}
            </motion.div>
          )}

          {viewMode === 'spotlight' && selectedCam && (
            <motion.div
              key="spotlight-view"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.22 }}
              className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
            >
              <div className="lg:col-span-8 p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-400/75 via-slate-200/80 to-indigo-400/70 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-indigo-500/45">
              <div className="relative rounded-2xl overflow-hidden bg-slate-950">
                <ResilientImage
                  src={resolveMediaUrl(selectedCam.feedImage, anprCameraFeedA)}
                  alt={selectedCam.name}
                  className="w-full h-80 object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex flex-wrap items-center justify-between gap-2 text-xs text-white font-mono">
                  <span>
                    {selectedCam.id} — {selectedCam.name} ({selectedCam.kind})
                  </span>
                  <div className="flex items-center gap-1.5 font-sans">
                    {(
                      [
                        { id: 'online' as const, en: 'Online', ar: 'متصل' },
                        { id: 'maintenance' as const, en: 'Maintenance', ar: 'صيانة' },
                        { id: 'offline' as const, en: 'Offline', ar: 'غير متصل' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={updatingCamStatusId === selectedCam.id}
                        onClick={() => handleSetCameraStatus(selectedCam.id, opt.id)}
                        className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold cursor-pointer transition-colors ${
                          selectedCam.status === opt.id
                            ? opt.id === 'online'
                              ? 'bg-emerald-500 text-white'
                              : opt.id === 'maintenance'
                                ? 'bg-amber-500 text-white'
                                : 'bg-rose-600 text-white'
                            : 'bg-black/55 text-slate-200 hover:bg-black/75'
                        }`}
                      >
                        {isAr ? opt.ar : opt.en}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              </div>
              <div className="lg:col-span-4 space-y-2">
                {state.cameras.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedCamId(c.id)}
                    className={`w-full p-2.5 rounded-xl border text-start flex items-center justify-between transition-all cursor-pointer ${
                      selectedCam.id === c.id
                        ? 'bg-sky-50/80 dark:bg-sky-950/35 border-[#0054A6] text-[#0054A6] dark:text-sky-400'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold">
                        {c.id} · {c.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {c.zoneId} · {c.coveredSpaces.join(', ')}
                      </div>
                    </div>
                    <ConnectionStatusLabel status={c.status} lang={lang} />
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {viewMode === 'site_vms' && (
            <motion.div
              key="site-vms-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="p-4 space-y-3"
            >
              {vmsBanner && (
                <div
                  className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 ${
                    vmsBanner.tone === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
                  }`}
                >
                  <span>{vmsBanner.text}</span>
                  <button
                    type="button"
                    onClick={() => setVmsBanner(null)}
                    className="cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Left Column: Parking Area Selector */}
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
                          <div
                            className={`text-[10.5px] font-mono ${
                              active ? 'text-sky-100' : 'text-slate-500'
                            }`}
                          >
                            {z.code} · {z.areaName || z.entityName || 'Active Site'}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-extrabold shrink-0 ${
                            active
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {count} {isAr ? 'كاميرا' : 'cams'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Right Column: Site Cameras & Live Stream VMS */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="rounded-3xl bg-slate-50/70 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                          <Video className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                          <span>
                            {activeZone?.name || activeZoneId} —{' '}
                            {isAr
                              ? 'نظام إدارة الكاميرات والبث المباشر (VMS)'
                              : 'Site Cameras & Live Stream VMS'}
                          </span>
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isAr
                            ? 'ربط كاميرات الموقع عبر RTSP / HLS / WebRTC مع دعم البث المباشر وقراءة اللوحات ANPR.'
                            : 'Integrate site cameras via RTSP, HLS, WebRTC, or HTTP-MJPEG with live stream HUD and automated ANPR.'}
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
                        className="rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-3 shadow-xs"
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
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                              {isAr ? 'نوع الكاميرا' : 'Camera Type'}
                            </label>
                            <select
                              value={camKind}
                              onChange={(e) => setCamKind(e.target.value as CameraUnit['kind'])}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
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
                              onChange={(e) =>
                                setCamProtocol(
                                  e.target.value as 'RTSP' | 'HLS' | 'WebRTC' | 'HTTP-MJPEG'
                                )
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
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
                                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px]"
                              />
                              <input
                                type="text"
                                value={camVendor}
                                onChange={(e) => setCamVendor(e.target.value)}
                                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px]"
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
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={camAnprEnabled}
                              onChange={(e) => setCamAnprEnabled(e.target.checked)}
                              className="rounded"
                            />
                            <span>
                              {isAr
                                ? 'تفعيل قراءة اللوحات ANPR تلقائياً'
                                : 'Enable Automated ANPR Plate Reading'}
                            </span>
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
                              disabled={vmsBusyId === 'add-cam'}
                              className="px-4 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004282] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              {isAr ? 'حفظ وربط البث' : 'Save & Connect Stream'}
                            </button>
                          </div>
                        </div>
                      </form>
                    )}

                    {zoneCameras.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
                        <Video className="w-8 h-8 text-slate-400 mx-auto" />
                        <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                          {isAr
                            ? 'لا توجد كاميرات موقع مرتبطة بهذه المنطقة بعد'
                            : 'No site cameras integrated in this parking area yet'}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {isAr
                            ? 'اضغط على "إضافة وربط كاميرا" لإدخال رابط البث المباشر RTSP / HLS / WebRTC.'
                            : 'Click "Integrate Site Camera" above to register an RTSP, HLS, WebRTC, or MJPEG stream.'}
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {zoneCameras.map((cam) => (
                          <div
                            key={cam.id}
                            className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-800/50 overflow-hidden shadow-2xs"
                          >
                            <div className="relative h-36 bg-slate-900">
                              <ResilientImage
                                src={resolveMediaUrl(cam.feedImage, anprCameraFeedA)}
                                alt={cam.name}
                                className="w-full h-full object-cover opacity-90"
                              />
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
                            <div className="p-3 space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                    {cam.id} · {cam.name}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-500 truncate">
                                    {cam.streamUrl || `rtsp://vms.saaed.ae:554/live/${cam.id}`}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={vmsBusyId === `del-${cam.id}`}
                                  onClick={() => handleDeleteCamera(cam.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                                  title={isAr ? 'إزالة الكاميرا' : 'Remove camera'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>
                                  {cam.kind} · {cam.resolution || '4K'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onCameraAction({ cameraId: cam.id, action: 'toggle_anpr' })
                                  }
                                  className={`font-bold cursor-pointer hover:underline ${
                                    cam.anprEnabled
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {cam.anprEnabled
                                    ? isAr
                                      ? 'ANPR مفعّل'
                                      : 'ANPR Active'
                                    : isAr
                                      ? 'فيديو فقط'
                                      : 'Video Only'}
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </div>

      {/* Built-in UAE ANPR Vision Scanner + Recognition Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-4 p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-indigo-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-indigo-500/40 shadow-xs">
          <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl p-4 space-y-3.5">
            {/* Header + Mode Switch */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0054A6] to-[#0284C7] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <ScanLine className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {isAr
                      ? 'محرك ANPR وتعرّف المركبات المحلي'
                      : 'Local UAE ANPR & Vehicle CV'}
                  </div>
                  <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                    {isAr
                      ? `بدون توكن · ${catalogSummary?.totalModels || 125}+ طراز سيارة · جميع الإمارات`
                      : `Zero Tokens · ${catalogSummary?.totalModels || 125}+ Car Models · All 7 Emirates`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setScannerTab('vision')}
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer ${
                    scannerTab === 'vision'
                      ? 'bg-[#0054A6] text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {isAr ? 'فحص الصور' : 'Photo CV'}
                </button>
                <button
                  type="button"
                  onClick={() => setScannerTab('models')}
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                    scannerTab === 'models'
                      ? 'bg-[#0054A6] text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Database className="w-3 h-3" />
                  <span>
                    {isAr
                      ? `السيارات (${catalogSummary?.totalModels || 125})`
                      : `Models (${catalogSummary?.totalModels || 125})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setScannerTab('manual')}
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer ${
                    scannerTab === 'manual'
                      ? 'bg-[#0054A6] text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {isAr ? 'يدوي' : 'Manual'}
                </button>
              </div>
            </div>

            {/* Auto-Verify Incoming RMS Photos Toggle */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-50/75 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/60">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-[#0054A6] dark:text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                    {isAr ? 'تدقيق تلقائي لصور الروبوت (RMS)' : 'Auto-Verify Incoming RMS Photos'}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {isAr
                      ? 'قراءة اللوحة + نوع وطراز ولون المركبة تلقائياً'
                      : 'Extracts plate + vehicle make, model & color on ingest'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={togglingAutoVerify}
                onClick={handleToggleAutoVerifyRms}
                aria-pressed={autoVerifyRms}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  autoVerifyRms ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                    autoVerifyRms ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {scannerTab === 'vision' ? (
              <div className="space-y-3">
                {/* Upload Dropzone */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectPhotoFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleSelectPhotoFile(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="relative rounded-2xl border-2 border-dashed border-sky-300/80 dark:border-sky-700/70 bg-slate-50/80 dark:bg-slate-900/70 hover:bg-sky-50/50 dark:hover:bg-sky-950/25 transition-colors cursor-pointer overflow-hidden"
                >
                  {previewUrl ? (
                    <div className="relative h-44 w-full bg-slate-950">
                      <img
                        src={previewUrl}
                        alt="Vehicle and UAE plate scan preview"
                        className="w-full h-full object-contain"
                      />
                      {scanningVision && (
                        <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 text-white px-4 text-center">
                          <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
                          <span className="text-xs font-bold">
                            {isAr
                              ? 'جاري قراءة اللوحة وتصنيف طراز ونوع السيارة...'
                              : 'Reading Plate & Classifying Vehicle Model...'}
                          </span>
                        </div>
                      )}
                      <div className="absolute bottom-2 end-2 px-2 py-1 rounded-lg bg-black/70 text-[10px] font-bold text-white inline-flex items-center gap-1">
                        <Upload className="w-3 h-3" />
                        <span>{isAr ? 'تغيير الصورة' : 'Replace Photo'}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="py-6 px-4 text-center space-y-1.5">
                      <div className="mx-auto w-10 h-10 rounded-xl bg-sky-500/12 text-[#0054A6] dark:text-sky-400 flex items-center justify-center">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {isAr ? 'ارفع صورة سيارة أو لوحة إماراتية' : 'Upload Vehicle or Plate Photo'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isAr
                          ? 'يستخرج رقم اللوحة + الطراز + النوع + اللون ويحفظ الصورة'
                          : 'Detects plate number, car make/model, body type & color'}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Scan Sources */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={scanningVision || !selectedCam}
                    onClick={() => {
                      if (!selectedCam) return;
                      const feedUrl = resolveMediaUrl(selectedCam.feedImage, anprCameraFeedA);
                      void runVisionRecognition({
                        cameraId: selectedCam.id,
                        previewDisplayUrl: feedUrl,
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0054A6] text-[11px] font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                    <span className="truncate">
                      {isAr ? `فحص ${selectedCam?.id}` : `Scan ${selectedCam?.id || 'Feed'}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={scanningVision}
                    onClick={() =>
                      void runVisionRecognition({
                        imageUrl: '/assets/aistudio/image_6c5b4eef.png',
                        previewDisplayUrl: '/assets/aistudio/image_6c5b4eef.png',
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0054A6] text-[11px] font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="truncate">
                      {isAr ? 'اختبار لوحة RAK' : 'Test RAK Plate'}
                    </span>
                  </button>
                </div>

                {/* Re-scan uploaded file button if loaded */}
                {uploadedBase64 && !scanningVision && (
                  <button
                    type="button"
                    onClick={() =>
                      void runVisionRecognition({
                        imageBase64: uploadedBase64,
                        mimeType: uploadedMime,
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                    <span>{isAr ? 'إعادة فحص الصورة' : 'Re-Scan Photo'}</span>
                  </button>
                )}

                {visionError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/70 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{visionError}</span>
                  </div>
                )}

                {visionResult && (
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-2.5">
                    {/* 1. License Plate OCR Result */}
                    {visionResult.detected ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <UaeLicensePlate plate={visionResult.formattedPlate} size="md" />
                          <div className="text-end">
                            <div className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                              {Math.round(visionResult.confidence * 100)}% {isAr ? 'ثقة' : 'CONF'}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {visionResult.latencyMs} ms · 0 tokens
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          <div className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                            <span className="text-slate-400 block text-[9.5px] uppercase font-bold">
                              {isAr ? 'الإمارة' : 'Emirate'}
                            </span>
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {visionResult.emirateName} ({visionResult.emirateCode})
                            </span>
                          </div>
                          <div className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                            <span className="text-slate-400 block text-[9.5px] uppercase font-bold">
                              {isAr ? 'الفئة' : 'Category'}
                            </span>
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {visionResult.plateCategory}
                            </span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="p-2 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                        <div className="font-bold text-[11.5px]">
                          {isAr ? 'اللوحة غير مقروءة في هذه الزاوية' : 'Plate Not Readable From This Angle'}
                        </div>
                        <p className="text-[10.5px] text-amber-700/90 dark:text-amber-300/80">
                          {visionResult.vehicleCv?.vehicleDetected
                            ? isAr
                              ? 'تم التعرّف على نوع وطراز المركبة أدناه — يمكنك إدخال رقم اللوحة يدوياً لحفظ الصورة والمركبة في الموقف.'
                              : 'Vehicle make & model were identified below. Enter the plate manually if you want to log this photo to a bay.'
                            : visionResult.reasoning ||
                              (isAr
                                ? 'حاول رفع صورة أوضح للسيارة أو اللوحة.'
                                : 'Try uploading a clearer photo of the vehicle or plate.')}
                        </p>
                      </div>
                    )}

                    {/* 2. Neural Vehicle Make / Model / Body Type / Color Readout */}
                    {visionResult.vehicleCv && (
                      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#0054A6] dark:text-sky-400">
                            <Car className="w-3.5 h-3.5" />
                            <span>
                              {isAr ? 'تصنيف المركبة بالرؤية الحاسوبية' : 'Computer Vision Vehicle ID'}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-500">
                            {visionResult.vehicleCv.catalogSize} {isAr ? 'طراز' : 'models'}
                          </span>
                        </div>

                        {visionResult.vehicleCv.vehicleDetected ? (
                          <div className="space-y-2">
                            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/90 border border-sky-200/80 dark:border-sky-800/60 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[10px] uppercase font-bold text-slate-400">
                                    {isAr ? 'الشركة والطراز' : 'Make & Model'}
                                  </div>
                                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                    {visionResult.vehicleCv.fullName}
                                  </div>
                                </div>
                                <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-bold shrink-0">
                                  {Math.round(visionResult.vehicleCv.modelConfidence * 100)}%
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-1">
                                <div className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/80">
                                  <span className="text-slate-400 block text-[9.5px] uppercase font-bold">
                                    {isAr ? 'نوع الهيكل' : 'Vehicle Type'}
                                  </span>
                                  <span className="font-bold text-slate-800 dark:text-slate-100">
                                    {visionResult.vehicleCv.bodyType}
                                  </span>
                                </div>
                                <div className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/80">
                                  <span className="text-slate-400 flex items-center gap-1 text-[9.5px] uppercase font-bold">
                                    <Palette className="w-2.5 h-2.5" />
                                    {isAr ? 'اللون' : 'Color'}
                                  </span>
                                  <span className="font-bold text-slate-800 dark:text-slate-100">
                                    {visionResult.vehicleCv.color}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Top-3 Model Matches */}
                            {visionResult.vehicleCv.topCandidates.length > 1 && (
                              <div className="space-y-1">
                                <div className="text-[10px] font-bold text-slate-400 uppercase">
                                  {isAr ? 'أقرب الطرازات المطابقة' : 'Top Trained Model Matches'}
                                </div>
                                <div className="space-y-1">
                                  {visionResult.vehicleCv.topCandidates.slice(0, 3).map((cand, idx) => (
                                    <div
                                      key={cand.id}
                                      className="flex items-center justify-between gap-2 text-[10.5px] px-2 py-1 rounded-lg bg-white/80 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60"
                                    >
                                      <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                                        {idx + 1}. {cand.fullName}{' '}
                                        <span className="text-slate-400 font-normal">({cand.bodyType})</span>
                                      </span>
                                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400 shrink-0">
                                        {Math.round(cand.confidence * 100)}%
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-[10.5px] text-slate-500 dark:text-slate-400">
                            {visionResult.vehicleCv.sceneType === 'plate_closeup'
                              ? isAr
                                ? 'هذه صورة مقربة للوحة فقط — ارفع صورة كاملة للمركبة للتعرّف أيضاً على الشركة والطراز ونوع الهيكل واللون.'
                                : 'Plate close-up detected — upload a full vehicle photo to also classify make, model, body type & color.'
                              : isAr
                                ? 'لم يتم اكتشاف هيكل مركبة كامل في الصورة.'
                                : 'Full vehicle body was not clearly visible in this frame.'}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 3. Record Photo + Plate + Vehicle Model to Bay */}
                    {(visionResult.detected || visionResult.vehicleCv?.vehicleDetected) && (
                      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                        {!visionResult.detected && (
                          <div>
                            <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {isAr ? 'رقم اللوحة للتسجيل في الموقف' : 'Plate Number for Bay Record'}
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              value={plateInput}
                              onChange={(e) => setPlateInput(e.target.value)}
                              placeholder="RAK M 88041"
                              className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.camTargetSlot}
                          </label>
                          <div className="relative">
                            <select
                              value={targetSpaceId}
                              onChange={(e) => setTargetSpaceId(e.target.value)}
                              className="w-full appearance-none ps-2.5 pe-7 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 cursor-pointer"
                            >
                              {state.spaces.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.code} ({s.zoneId} · {s.type})
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" />
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy || (!visionResult.detected && !plateInput.trim())}
                          onClick={handleRecordVisionRead}
                          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
                        >
                          {visionRecorded ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {isAr
                                  ? 'تم حفظ الصورة والمركبة واللوحة في النظام'
                                  : 'Saved Photo, Plate & Vehicle to Bay'}
                              </span>
                            </>
                          ) : (
                            <>
                              <ScanLine className="w-3.5 h-3.5" />
                              <span className="truncate">
                                {isAr
                                  ? `حفظ ${visionResult.detected ? visionResult.formattedPlate : plateInput.trim().toUpperCase()} + الصورة في الموقف`
                                  : `Save ${visionResult.detected ? visionResult.formattedPlate : plateInput.trim().toUpperCase()} + Photo to Bay`}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : scannerTab === 'models' ? (
              <div className="space-y-3">
                {/* Catalog Summary Header */}
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-sm font-extrabold font-mono text-[#0054A6] dark:text-sky-400">
                      {catalogSummary?.totalModels || 125}
                    </div>
                    <div className="text-[9.5px] font-bold text-slate-500">
                      {isAr ? 'إجمالي الطرازات' : 'Trained Models'}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-sm font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                      {catalogSummary?.makes.length || 32}
                    </div>
                    <div className="text-[9.5px] font-bold text-slate-500">
                      {isAr ? 'شركة مصنعة' : 'Car Makes'}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-sm font-extrabold font-mono text-indigo-600 dark:text-indigo-400">
                      {catalogSummary?.customCount || 0}
                    </div>
                    <div className="text-[9.5px] font-bold text-slate-500">
                      {isAr ? 'تدريب مخصص' : 'Custom Trained'}
                    </div>
                  </div>
                </div>

                {/* Train New Car Model Form */}
                <form
                  onSubmit={handleTrainCustomModel}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/85 border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                      <Plus className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                      <span>
                        {isAr ? 'تدريب طراز سيارة جديد محلياً' : 'Train New Car Model Locally'}
                      </span>
                    </div>
                    <span className="text-[9.5px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      0 tokens
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={trainMake}
                      onChange={(e) => setTrainMake(e.target.value)}
                      placeholder={isAr ? 'الشركة (مثل Toyota)' : 'Make (e.g. Toyota)'}
                      className="px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={trainModel}
                      onChange={(e) => setTrainModel(e.target.value)}
                      placeholder={isAr ? 'الطراز (مثل Land Cruiser)' : 'Model (e.g. Patrol Nismo)'}
                      className="px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative">
                      <select
                        value={trainBodyType}
                        onChange={(e) => setTrainBodyType(e.target.value)}
                        className="w-full appearance-none ps-2.5 pe-6 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 cursor-pointer"
                      >
                        {(
                          catalogSummary?.bodyTypes || [
                            'SUV / 4x4',
                            'Sedan',
                            'Pickup Truck',
                            'Hatchback',
                            'Coupe / Sports Car',
                            'Van / MPV',
                            'Commercial Truck',
                            'Motorcycle',
                          ]
                        ).map((bt) => (
                          <option key={bt} value={bt}>
                            {bt}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3 h-3 text-slate-400 pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" />
                    </div>

                    <div>
                      <input
                        ref={trainFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          handleSelectTrainPhoto(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => trainFileInputRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-bold rounded-xl border border-dashed border-sky-400/80 dark:border-sky-600 bg-white dark:bg-slate-800 text-[#0054A6] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer truncate"
                      >
                        <Upload className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {trainPhotoPreview
                            ? isAr
                              ? 'تم إرفاق صورة'
                              : 'Photo Attached'
                            : isAr
                              ? 'صورة مرجعية (اختياري)'
                              : 'Ref Photo (Opt.)'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {trainPhotoPreview && (
                    <div className="flex items-center gap-2 p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <img
                        src={trainPhotoPreview}
                        alt="Training reference preview"
                        className="w-12 h-9 object-cover rounded-lg"
                      />
                      <div className="flex-1 min-w-0 text-[10.5px] text-slate-600 dark:text-slate-300 truncate">
                        {isAr
                          ? 'سيتم دمج البصمة البصرية للصورة مع التدريب'
                          : 'Visual embedding will be fused with model label'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTrainPhotoBase64(null);
                          setTrainPhotoPreview(null);
                        }}
                        className="text-[10px] font-bold text-rose-600 hover:underline px-1.5 cursor-pointer"
                      >
                        {isAr ? 'حذف' : 'Remove'}
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={trainingModel || !trainMake.trim() || !trainModel.trim()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold rounded-xl bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] text-white shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {trainingModel ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{isAr ? 'جاري التدريب المحلي...' : 'Training Local Neural Vector...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isAr ? 'تدريب وحفظ الطراز' : 'Train & Save Car Model'}</span>
                      </>
                    )}
                  </button>

                  {trainMessage && (
                    <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 text-[10.5px] text-emerald-700 dark:text-emerald-300 font-semibold">
                      {trainMessage}
                    </div>
                  )}
                  {trainError && (
                    <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/60 text-[10.5px] text-rose-700 dark:text-rose-300">
                      {trainError}
                    </div>
                  )}
                </form>

                {/* Searchable Trained Car Models Browser */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={catalogSearch}
                        onChange={(e) => setCatalogSearch(e.target.value)}
                        placeholder={
                          isAr ? 'ابحث في جميع الطرازات...' : 'Search trained car models...'
                        }
                        className="w-full ps-8 pe-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <select
                      value={catalogMakeFilter}
                      onChange={(e) => setCatalogMakeFilter(e.target.value)}
                      className="px-2 py-1.5 text-[11px] rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 max-w-[115px] cursor-pointer"
                    >
                      <option value="ALL">{isAr ? 'كل الشركات' : 'All Makes'}</option>
                      {(catalogSummary?.makes || []).map((mk) => (
                        <option key={mk} value={mk}>
                          {mk}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 bg-white/80 dark:bg-slate-900/60">
                    {(catalogSummary?.allModels || [])
                      .filter((m) => {
                        if (catalogMakeFilter !== 'ALL' && m.make !== catalogMakeFilter) return false;
                        if (!catalogSearch.trim()) return true;
                        const q = catalogSearch.trim().toLowerCase();
                        return `${m.make} ${m.model} ${m.bodyType}`.toLowerCase().includes(q);
                      })
                      .slice(0, 60)
                      .map((entry) => (
                        <div
                          key={entry.id}
                          className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {entry.make} {entry.model}
                            </span>
                            {entry.isCustom && (
                              <span className="ms-1.5 px-1.5 py-0.2 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[9.5px] font-bold">
                                {isAr ? 'مخصص' : 'Custom'}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                            {entry.bodyType}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRunAnprTest} className="space-y-3.5">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t.camSourceCamera}
                    </label>
                    <div className="relative">
                      <select
                        value={selectedCamId}
                        onChange={(e) => setSelectedCamId(e.target.value)}
                        className="w-full appearance-none ps-3 pe-8 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                      >
                        {state.cameras.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.id} — {c.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t.camTargetSlot}
                    </label>
                    <div className="relative">
                      <select
                        value={targetSpaceId}
                        onChange={(e) => setTargetSpaceId(e.target.value)}
                        className="w-full appearance-none ps-3 pe-8 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                      >
                        {state.spaces.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} ({s.zoneId} · {s.type})
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t.recognizedPlate}
                    </label>
                    <div className="flex items-center gap-2 mb-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={plateInput}
                        onChange={(e) => setPlateInput(e.target.value)}
                        className="flex-1 px-3 py-2 text-sm font-mono font-bold rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                      />
                      <UaeLicensePlate plate={plateInput} size="sm" />
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPlateInput('RAK M 88041')}
                        className="text-emerald-600 dark:text-emerald-400 hover:underline font-mono font-semibold cursor-pointer"
                      >
                        RAK M 88041
                      </button>
                      <span className="text-slate-400">·</span>
                      <button
                        type="button"
                        onClick={() => setPlateInput('AD 5 12345')}
                        className="text-[#E11D48] dark:text-rose-400 hover:underline font-mono font-semibold cursor-pointer"
                      >
                        AD 5 12345
                      </button>
                      <span className="text-slate-400">·</span>
                      <button
                        type="button"
                        onClick={() => setPlateInput('DXB B 67890')}
                        className="text-[#0054A6] dark:text-sky-400 hover:underline font-mono font-semibold cursor-pointer"
                      >
                        DXB B 67890
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold rounded-xl bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] text-white shadow-sm shadow-sky-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.015] active:scale-[0.985] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  <span>{t.camSubmitObservation}</span>
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Paginated Recognition & Vehicles Ledger Grid / Human-in-the-Loop Teach ANPR */}
        <div className="xl:col-span-8 space-y-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setLedgerMode('vehicles')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                ledgerMode === 'vehicles'
                  ? 'bg-[#0054A6] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {isAr ? 'سجل المركبات' : 'Vehicles Ledger'}
            </button>
            <button
              type="button"
              onClick={() => setLedgerMode('teach')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                ledgerMode === 'teach'
                  ? 'bg-[#0054A6] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <span>{isAr ? 'تدريب ANPR' : 'Teach ANPR'}</span>
              <span className="px-1.5 py-0.2 rounded bg-white/20 font-mono text-[10px]">
                {state.anprLearning?.totalSamples ?? 0}
              </span>
            </button>
          </div>

          {ledgerMode === 'vehicles' ? (
            <VehiclesRegistryGrid state={state} lang={lang} compact />
          ) : (
            <AnprTeachPanel state={state} lang={lang} onRefreshState={onRefreshState} />
          )}
        </div>
      </div>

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
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="text-sm font-extrabold truncate">
                    {liveStreamCam.id} · {liveStreamCam.name}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-mono text-[10px]">
                    {liveStreamCam.streamProtocol || 'RTSP'} · {liveStreamCam.fps} FPS
                  </span>
                  {liveStreamCam.anprEnabled && (
                    <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 font-mono text-[10px] font-bold">
                      ANPR LOCK
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setLiveStreamCam(null)}
                  className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative aspect-video bg-black">
                <ResilientImage
                  src={resolveMediaUrl(liveStreamCam.feedImage, anprCameraFeedA)}
                  alt={liveStreamCam.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-3 start-3 end-3 px-3.5 py-2 rounded-xl bg-slate-950/80 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-emerald-300 truncate">
                    {liveStreamCam.streamUrl ||
                      `rtsp://vms.saaed.ae:554/live/${liveStreamCam.id}`}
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

