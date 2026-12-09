import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { LANGUAGE_OPTIONS, type Language } from '../i18n/translations';

interface LanguageDropdownProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  variant?: 'header' | 'sidebar' | 'sidebar_compact' | 'login';
  align?: 'start' | 'end';
  openDirection?: 'down' | 'up';
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  minWidth: number;
}

export function LanguageDropdown({
  lang,
  onChangeLang,
  variant = 'header',
  align = 'end',
  openDirection = 'down',
}: LanguageDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<MenuCoords>({ minWidth: 210 });

  const currentOption = LANGUAGE_OPTIONS.find((o) => o.code === lang) || LANGUAGE_OPTIONS[0];

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const isRtl =
      typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuWidth = Math.max(210, Math.round(rect.width));
    const gap = 8;

    // Auto-flip vertically if space is tight
    const estMenuHeight = 220;
    let effectiveDir = openDirection;
    if (openDirection === 'down' && rect.bottom + estMenuHeight > vh && rect.top > estMenuHeight) {
      effectiveDir = 'up';
    } else if (openDirection === 'up' && rect.top - estMenuHeight < 0 && vh - rect.bottom > estMenuHeight) {
      effectiveDir = 'down';
    }

    const alignRight =
      (align === 'end' && !isRtl) || (align === 'start' && isRtl);

    let left: number;
    if (alignRight) {
      left = rect.right - menuWidth;
    } else {
      left = rect.left;
    }
    // Clamp inside viewport bounds cleanly
    left = Math.max(8, Math.min(vw - menuWidth - 8, left));

    if (effectiveDir === 'up') {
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
  }, [align, openDirection]);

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

  const triggerClass =
    variant === 'login'
      ? 'inline-flex items-center gap-2 bg-white/90 hover:bg-white backdrop-blur-xl px-4 py-2.5 rounded-2xl shadow-sm border border-white/95 text-xs font-bold text-[#0F2942] transition-all cursor-pointer whitespace-nowrap'
      : variant === 'sidebar_compact'
        ? 'w-10 h-9 flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shadow-2xs'
        : variant === 'sidebar'
          ? 'w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shadow-2xs whitespace-nowrap'
          : 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-slate-100/90 hover:bg-slate-200/90 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white transition-all cursor-pointer whitespace-nowrap';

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
                aria-label="Select Language"
                style={{
                  position: 'fixed',
                  top: coords.top,
                  bottom: coords.bottom,
                  left: coords.left,
                  minWidth: coords.minWidth,
                  zIndex: 9999,
                }}
                className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-400/85 via-white/95 to-teal-400/75 dark:from-sky-500/60 dark:via-slate-700 dark:to-emerald-500/50 shadow-[0_20px_50px_rgba(15,23,42,0.28)]"
              >
                <div className="rounded-2xl bg-white/98 dark:bg-slate-900/98 backdrop-blur-2xl p-1.5 space-y-1">
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const selected = opt.code === lang;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onChangeLang(opt.code);
                          setOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                          selected
                            ? 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white shadow-xs font-bold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 font-semibold'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-extrabold shrink-0 ${
                              selected
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700'
                            }`}
                          >
                            {opt.short}
                          </span>
                          <div className="text-start min-w-0">
                            <div className="leading-tight truncate">{opt.nativeLabel}</div>
                            <div
                              className={`text-[10px] leading-tight ${
                                selected ? 'text-sky-100' : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {opt.englishLabel}
                            </div>
                          </div>
                        </div>

                        {selected && <Check className="w-3.5 h-3.5 shrink-0 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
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
        title={`${currentOption.nativeLabel} (${currentOption.englishLabel})`}
        className={triggerClass}
      >
        <Globe className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400 shrink-0" />
        {variant !== 'sidebar_compact' && (
          <>
            <span>{currentOption.nativeLabel}</span>
            <span className="hidden sm:inline-block px-1 py-0.2 rounded bg-[#0054A6]/10 dark:bg-sky-500/20 text-[#0054A6] dark:text-sky-300 font-mono text-[9.5px] font-extrabold">
              {currentOption.short}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 opacity-70 transition-transform duration-200 shrink-0 ${
                open ? 'rotate-180' : ''
              }`}
            />
          </>
        )}
      </motion.button>

      {menuPortal}
    </div>
  );
}
