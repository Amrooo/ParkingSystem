import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Building2, Check, ChevronDown, Layers, MapPin, Trash2, X } from 'lucide-react';
import type { ParkingArea, ParkingSpace, ParkingZone } from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';

interface ParkingAreaDropdownProps {
  lang: Language;
  areas: ParkingArea[];
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  selectedAreaId: string;
  onSelectArea: (areaId: string) => void;
  onDeleteArea?: (area: ParkingArea) => Promise<void> | void;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left?: number;
  minWidth: number;
}

function getShortAreaTitle(area: ParkingArea): string {
  const cleaned = area.name
    .replace(/\s*&?\s*Downtown\s+Smart\s+Precinct/i, '')
    .replace(/\s*Waterfront\s+Precinct/i, '')
    .replace(/\s*Cultural\s*&?\s*Leisure\s+Precinct/i, '')
    .replace(/\s*Smart\s+Precinct/i, '')
    .replace(/\s*Precinct/i, '')
    .replace(/\s*With\s+Doc\b/i, '')
    .replace(/\s*Station\s+Lot\b/i, '')
    .trim();
  if (cleaned) return cleaned;
  return area.name || area.code;
}

export function ParkingAreaDropdown({
  lang,
  areas,
  zones,
  spaces,
  selectedAreaId,
  onSelectArea,
  onDeleteArea,
}: ParkingAreaDropdownProps) {
  const [open, setOpen] = useState(false);
  const [confirmDeleteArea, setConfirmDeleteArea] = useState<ParkingArea | null>(null);
  const [deleting, setDeleting] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<MenuCoords>({ minWidth: 300 });

  const selectedArea =
    selectedAreaId === 'ALL' ? null : areas.find((a) => a.id === selectedAreaId) || areas[0] || null;

  const activeZones = selectedArea
    ? zones.filter((z) => z.areaId === selectedArea.id)
    : zones;
  const activeZoneIds = new Set(activeZones.map((z) => z.id));
  const activeBaysCount = spaces.filter((s) => activeZoneIds.has(s.zoneId)).length;

  const triggerLabel = selectedArea
    ? getShortAreaTitle(selectedArea)
    : pickLang(lang, {
        en: 'All Areas',
        ar: 'كل المناطق',
        ur: 'تمام ایریاز',
        ru: 'Все зоны',
      });

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const isRtl =
      typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuWidth = Math.min(vw - 16, Math.max(300, Math.round(rect.width)));
    const gap = 8;
    const estMenuHeight = Math.min(360, 90 + (areas.length + 1) * 58);

    let left = isRtl ? rect.left : rect.right - menuWidth;
    left = Math.max(8, Math.min(vw - menuWidth - 8, left));

    if (rect.bottom + estMenuHeight > vh && rect.top > estMenuHeight) {
      setCoords({
        bottom: Math.max(8, vh - rect.top + gap),
        left,
        minWidth: menuWidth,
      });
    } else {
      setCoords({
        top: Math.min(vh - estMenuHeight - 8, rect.bottom + gap),
        left,
        minWidth: menuWidth,
      });
    }
  }, [areas.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => updateCoords();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updateCoords]);

  const menuPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                initial={{ opacity: 0, y: coords.bottom !== undefined ? 6 : -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.bottom !== undefined ? 6 : -6, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                role="listbox"
                aria-label={pickLang(lang, {
                  en: 'Select Parking Area',
                  ar: 'اختر منطقة المواقف',
                  ur: 'پارکنگ ایریا منتخب کریں',
                  ru: 'Выберите парковку',
                })}
                style={{
                  position: 'fixed',
                  top: coords.top,
                  bottom: coords.bottom,
                  left: coords.left,
                  width: coords.minWidth,
                  zIndex: 9999,
                }}
                className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-400/85 via-white/95 to-teal-400/75 dark:from-sky-500/60 dark:via-slate-700 dark:to-emerald-500/50 shadow-[0_20px_50px_rgba(15,23,42,0.28)]"
              >
                <div className="rounded-2xl bg-white/98 dark:bg-slate-900/98 backdrop-blur-2xl p-1.5 space-y-1 max-h-[380px] overflow-y-auto">
                  <div className="px-2.5 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    <span>
                      {pickLang(lang, {
                        en: 'Parking Areas',
                        ar: 'مناطق المواقف',
                        ur: 'پارکنگ ایریاز',
                        ru: 'Парковочные зоны',
                      })}
                    </span>
                    <span className="font-mono">
                      {areas.length}{' '}
                      {pickLang(lang, { en: 'areas', ar: 'مناطق', ur: 'ایریاز', ru: 'зон' })}
                    </span>
                  </div>

                  {areas.map((area) => {
                    const isSelected = selectedAreaId === area.id;
                    const areaZones = zones.filter((z) => z.areaId === area.id);
                    const areaZoneIds = new Set(areaZones.map((z) => z.id));
                    const areaBays = spaces.filter((s) => areaZoneIds.has(s.zoneId)).length;
                    const freeBays = spaces.filter(
                      (s) => areaZoneIds.has(s.zoneId) && s.status === 'free'
                    ).length;

                    return (
                      <div
                        key={area.id}
                        className={`w-full flex items-center justify-between gap-1.5 rounded-xl text-xs transition-all ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white shadow-xs font-bold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 font-semibold'
                        }`}
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onSelectArea(area.id);
                            setOpen(false);
                          }}
                          className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 cursor-pointer text-start"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`mt-0.5 px-1.5 py-0.5 rounded font-mono text-[9.5px] font-extrabold shrink-0 ${
                                isSelected
                                  ? 'bg-white/20 text-white'
                                  : 'bg-sky-500/10 text-[#0054A6] dark:text-sky-300 border border-sky-500/20'
                              }`}
                            >
                              {area.code}
                            </span>
                            <div className="min-w-0">
                              <div className="leading-snug truncate">{area.name}</div>
                              <div
                                className={`text-[10px] leading-tight mt-0.5 truncate flex items-center gap-1.5 ${
                                  isSelected ? 'text-sky-100' : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                <span>{area.district}</span>
                                <span>·</span>
                                <span className="font-mono tabular-nums">
                                  {areaZones.length}z · {freeBays}/{areaBays} free
                                </span>
                              </div>
                            </div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 shrink-0 text-white" />}
                        </button>
                        {onDeleteArea && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpen(false);
                              setConfirmDeleteArea(area);
                            }}
                            title={pickLang(lang, {
                              en: `Remove ${area.name}`,
                              ar: `حذف ${area.name}`,
                            })}
                            aria-label={`Remove ${area.name}`}
                            className={`me-1.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              isSelected
                                ? 'text-white/80 hover:text-white hover:bg-rose-500/80'
                                : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                  <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedAreaId === 'ALL'}
                      onClick={() => {
                        onSelectArea('ALL');
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                        selectedAreaId === 'ALL'
                          ? 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white shadow-xs font-bold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 font-semibold'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 text-start">
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            selectedAreaId === 'ALL'
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="leading-tight truncate">
                            {pickLang(lang, {
                              en: 'All Parking Areas',
                              ar: 'جميع مناطق المواقف',
                              ur: 'تمام پارکنگ ایریاز',
                              ru: 'Все парковки',
                            })}
                          </div>
                          <div
                            className={`text-[10px] font-mono tabular-nums leading-tight mt-0.5 ${
                              selectedAreaId === 'ALL'
                                ? 'text-sky-100'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {zones.length}z · {spaces.length} bays network-wide
                          </div>
                        </div>
                      </div>

                      {selectedAreaId === 'ALL' && <Check className="w-4 h-4 shrink-0 text-white" />}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  const confirmModalPortal =
    typeof document !== 'undefined' && confirmDeleteArea
      ? createPortal(
          <div
            className="fixed inset-0 z-[10000] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => !deleting && setConfirmDeleteArea(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-5 bg-gradient-to-r from-rose-600 to-red-600 text-white flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold">
                      {pickLang(lang, {
                        en: 'Remove Parking Area?',
                        ar: 'حذف منطقة المواقف؟',
                      })}
                    </h3>
                    <p className="text-[11px] text-rose-100">
                      {pickLang(lang, {
                        en: 'This action removes the area and all linked zones & bays.',
                        ar: 'سيتم حذف هذه المنطقة وجميع المناطق الفرعية والمواقف التابعة لها.',
                      })}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteArea(null)}
                  className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 sm:p-5 space-y-4">
                <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono text-[10px] font-bold">
                      {confirmDeleteArea.code}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {confirmDeleteArea.name}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {(() => {
                      const zList = zones.filter((z) => z.areaId === confirmDeleteArea.id);
                      const zIds = new Set(zList.map((z) => z.id));
                      const bCount = spaces.filter((s) => zIds.has(s.zoneId)).length;
                      return pickLang(lang, {
                        en: `${zList.length} zone(s) and ${bCount} parking bay(s) will be permanently removed across Control Room, Inspector, and Customer portals.`,
                        ar: `سيتم حذف ${zList.length} منطقة فرعية و ${bCount} موقف نهائياً من غرفة العمليات وتطبيق المفتش وتطبيق العميل.`,
                      });
                    })()}
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDeleteArea(null)}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {pickLang(lang, { en: 'Cancel', ar: 'إلغاء' })}
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={async () => {
                      if (!onDeleteArea || !confirmDeleteArea) return;
                      setDeleting(true);
                      try {
                        await onDeleteArea(confirmDeleteArea);
                        setConfirmDeleteArea(null);
                      } finally {
                        setDeleting(false);
                      }
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {deleting
                        ? pickLang(lang, { en: 'Removing...', ar: 'جارٍ الحذف...' })
                        : pickLang(lang, { en: 'Yes, Remove Area', ar: 'نعم، حذف المنطقة' })}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative">
      <motion.button
        ref={triggerRef}
        type="button"
        whileHover={{ y: -1, scale: 1.015 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={pickLang(lang, {
          en: 'Load Parking Area',
          ar: 'تحميل منطقة المواقف',
          ur: 'پارکنگ ایریا منتخب کریں',
          ru: 'Выбрать парковку',
        })}
        title={
          selectedArea
            ? `${selectedArea.code} · ${selectedArea.name} (${activeZones.length} zones · ${activeBaysCount} bays)`
            : `${triggerLabel} (${zones.length} zones · ${spaces.length} bays)`
        }
        className="inline-flex items-center gap-1.5 h-9 ps-3 pe-2 text-xs font-bold rounded-xl bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] hover:from-[#0C2238] hover:via-[#004A94] hover:to-[#0277B3] text-white shadow-sm shadow-[#0054A6]/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
      >
        {selectedArea ? (
          <MapPin className="w-3.5 h-3.5 text-sky-200 shrink-0" />
        ) : (
          <Building2 className="w-3.5 h-3.5 text-sky-200 shrink-0" />
        )}

        <span className="max-w-[120px] sm:max-w-[165px] lg:max-w-[210px] truncate">{triggerLabel}</span>

        <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/15 font-mono text-[10px] font-bold tabular-nums text-sky-50 shrink-0">
          {activeZones.length}z
        </span>

        <span className="w-5 h-5 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
          <ChevronDown
            className={`w-3.5 h-3.5 text-white transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </motion.button>

      {menuPortal}
      {confirmModalPortal}
    </div>
  );
}
