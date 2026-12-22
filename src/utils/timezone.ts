/**
 * Platform-wide Timezone Manager
 * Default: UAE Standard Time ('Asia/Dubai', UTC+4).
 * Automatically adapts to customer/site GPS coordinates when available,
 * while guaranteeing UAE Time ('Asia/Dubai') as the consistent default across all portals.
 */

export const DEFAULT_UAE_TIMEZONE = 'Asia/Dubai';
const TZ_STORAGE_KEY = 'parkhub_active_timezone';

let activeTimeZone: string = DEFAULT_UAE_TIMEZONE;
let patched = false;

export function resolveTimeZoneForCoords(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return DEFAULT_UAE_TIMEZONE;
  // UAE (Abu Dhabi, Dubai, Sharjah, Ajman, UAQ, RAK, Fujairah)
  if (lat >= 22.0 && lat <= 26.5 && lng >= 51.0 && lng <= 56.6) return 'Asia/Dubai';
  // Qatar
  if (lat >= 24.4 && lat <= 26.3 && lng >= 50.6 && lng <= 51.7) return 'Asia/Qatar';
  // Bahrain
  if (lat >= 25.7 && lat <= 26.4 && lng >= 50.3 && lng <= 50.85) return 'Asia/Bahrain';
  // Kuwait
  if (lat >= 28.5 && lat <= 30.2 && lng >= 46.5 && lng <= 48.6) return 'Asia/Kuwait';
  // Oman
  if (lat >= 16.6 && lat <= 26.4 && lng >= 56.6 && lng <= 60.0) return 'Asia/Muscat';
  // Saudi Arabia
  if (lat >= 16.0 && lat <= 32.2 && lng >= 34.5 && lng <= 55.7) return 'Asia/Riyadh';
  // Moscow Pilot
  if (lat >= 54.0 && lat <= 57.0 && lng >= 36.0 && lng <= 39.5) return 'Europe/Moscow';
  return DEFAULT_UAE_TIMEZONE;
}

export function getActiveTimeZone(): string {
  return activeTimeZone || DEFAULT_UAE_TIMEZONE;
}

export function setActiveTimeZone(tz: string): void {
  try {
    // Validate IANA timezone string before applying
    new Intl.DateTimeFormat('en-GB', { timeZone: tz }).format(new Date());
    activeTimeZone = tz;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TZ_STORAGE_KEY, tz);
    }
  } catch {
    activeTimeZone = DEFAULT_UAE_TIMEZONE;
  }
}

export function syncTimeZoneFromLocation(lat: number, lng: number): string {
  const resolved = resolveTimeZoneForCoords(lat, lng);
  setActiveTimeZone(resolved);
  return resolved;
}

export function formatStampDateTime(dt: Date, tz: string = getActiveTimeZone()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(dt);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
  } catch {
    const pad2 = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())}`;
  }
}

/**
 * Installs UAE Time ('Asia/Dubai') as the default timezone for all Date.prototype.toLocale*
 * calls across Admin, Operations, Field Inspector, and Customer portals unless a caller
 * explicitly provides options.timeZone.
 */
export function installDefaultPlatformTimeZone(): void {
  if (patched) return;
  patched = true;

  // Always start on UAE Time by default unless a valid customer-location override was stored
  activeTimeZone = DEFAULT_UAE_TIMEZONE;
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(TZ_STORAGE_KEY);
    if (saved) {
      setActiveTimeZone(saved);
    }
  }

  const origTime = Date.prototype.toLocaleTimeString;
  const origDate = Date.prototype.toLocaleDateString;
  const origStr = Date.prototype.toLocaleString;

  const withDefaultTz = (options?: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions => {
    if (options && options.timeZone) return options;
    return { ...(options || {}), timeZone: getActiveTimeZone() };
  };

  Date.prototype.toLocaleTimeString = function (
    locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions
  ) {
    return origTime.call(this, locales, withDefaultTz(options));
  };

  Date.prototype.toLocaleDateString = function (
    locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions
  ) {
    return origDate.call(this, locales, withDefaultTz(options));
  };

  Date.prototype.toLocaleString = function (
    locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions
  ) {
    return origStr.call(this, locales, withDefaultTz(options));
  };
}
