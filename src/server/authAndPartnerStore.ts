import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { AuthSessionUser, PartnerKeySummary, UserRole } from '../types/parkingHub.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const AUTH_STORE_FILE = path.resolve(DATA_DIR, 'auth-store.json');

// Ephemeral HMAC signing key fallback when SESSION_SECRET is not set in env
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

interface PersistedAuthStore {
  passwordHash?: string;
  passwordSalt?: string;
  claimedAt?: string;
  partnerKeyHash?: string;
  partnerKeyPrefix?: string;
  partnerKeyRotatedAt?: string;
  partnerKeyRotatedBy?: string;
}

const revokedTokens = new Set<string>();
const failedLoginBuckets = new Map<string, { count: number; lockUntilMs: number }>();

function assertSafeDataPath(target: string): string {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Unsafe storage path');
  }
  return resolved;
}

let storeCache: PersistedAuthStore = {};

export function loadAuthStore(): PersistedAuthStore {
  try {
    const safePath = assertSafeDataPath(AUTH_STORE_FILE);
    if (fs.existsSync(safePath)) {
      const parsed = JSON.parse(fs.readFileSync(safePath, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        storeCache = parsed as PersistedAuthStore;
      }
    }
  } catch {
    storeCache = {};
  }
  return storeCache;
}

function saveAuthStore(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const safePath = assertSafeDataPath(AUTH_STORE_FILE);
    fs.writeFileSync(safePath, JSON.stringify(storeCache, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[AuthStore] Unable to persist auth store:', err instanceof Error ? err.message : err);
  }
}

loadAuthStore();

// Build the complete SAAED user directory (4 core roles + 30 field inspectors + legacy aliases)
const BASE_USERS: AuthSessionUser[] = [
  {
    id: 'USR-ADMIN-01',
    email: 'admin@saaed.ae',
    fullName: 'Amro Ahmed',
    fullNameAr: 'عمرو أحمد',
    role: 'admin',
    roleTitle: 'System Administrator',
    roleTitleAr: 'مدير النظام',
    department: 'SAAED Traffic Systems · PMO',
    defaultRoute: '/anpr/teach',
  },
  {
    id: 'USR-OPS-01',
    email: 'ops@saaed.ae',
    fullName: 'Khalid Al Mansoori',
    fullNameAr: 'خالد المنصوري',
    role: 'ops',
    roleTitle: 'Operations Control',
    roleTitleAr: 'غرفة العمليات',
    department: 'Smart Parking Operations',
    defaultRoute: '/ops',
  },
  {
    id: 'USR-TOW-01',
    email: 'towing@saaed.ae',
    fullName: 'Mansoor Al Suwaidi',
    fullNameAr: 'منصور السويدي',
    role: 'towing_manager',
    roleTitle: 'Towing Manager',
    roleTitleAr: 'مدير عمليات القطر والونش',
    department: 'SAAED Roadside & Towing Recovery',
    defaultRoute: '/towing',
  },
  {
    id: 'USR-DRV-01',
    email: 'customer@saaed.ae',
    fullName: 'Khalid Al Mansoori',
    fullNameAr: 'خالد المنصوري',
    role: 'driver',
    roleTitle: 'Customer (ParkPay UAE)',
    roleTitleAr: 'العميل (تطبيق المواقف)',
    department: 'Public Motorist',
    driverId: 'DRV-UAE-8841',
    defaultRoute: '/driver',
  },
];

const INSPECTOR_NAMES: Array<[string, string]> = [
  ['Rashid Al Nuaimi', 'راشد النعيمي'],
  ['Hamdan Al Suwaidi', 'حمدان السويدي'],
  ['Sara Al Hashimi', 'سارة الهاشمي'],
  ['Omar Al Kaabi', 'عمر الكعبي'],
  ['Noura Al Zaabi', 'نورة الزعابي'],
  ['Saeed Al Mazrouei', 'سعيد المزروعي'],
  ['Mariam Al Ketbi', 'مريم الكتبي'],
  ['Majid Al Shamsi', 'ماجد الشامسي'],
  ['Fatima Al Muhairi', 'فاطمة المهيري'],
  ['Ali Al Rumaithi', 'علي الرميثي'],
];

const INSPECTOR_USERS: AuthSessionUser[] = Array.from({ length: 30 }, (_, idx) => {
  const num = idx + 1;
  const [enName, arName] = INSPECTOR_NAMES[idx % INSPECTOR_NAMES.length];
  const suffix = idx >= INSPECTOR_NAMES.length ? ` #${num}` : '';
  return {
    id: `USR-INS-${String(num).padStart(2, '0')}`,
    email: `inspector${num}@saaed.ae`,
    fullName: `${enName}${suffix}`,
    fullNameAr: `${arName}${suffix}`,
    role: 'inspector',
    roleTitle: 'Field Inspector',
    roleTitleAr: 'المفتش الميداني',
    department: 'Mobile Field Enforcement',
    inspectorId: `INS-${String(num).padStart(2, '0')}`,
    defaultRoute: '/field',
  };
});

const EMAIL_ALIASES: Record<string, string> = {
  'amro.ahmed@saaed.ae': 'admin@saaed.ae',
  'dispatcher.rms@saaed.ae': 'ops@saaed.ae',
  'inspector.anpr@saaed.ae': 'ops@saaed.ae',
};

export const ALL_AUTH_USERS: AuthSessionUser[] = [...BASE_USERS, ...INSPECTOR_USERS];

export function findAuthUserByEmail(rawEmail: string): AuthSessionUser | undefined {
  const cleaned = String(rawEmail || '').trim().toLowerCase();
  const resolved = EMAIL_ALIASES[cleaned] || cleaned;
  return ALL_AUTH_USERS.find((u) => u.email === resolved);
}

export function isAuthConfigured(): { configured: boolean; source: 'env' | 'claimed' | 'unclaimed' } {
  if ((process.env.SAAED_AUTH_PASSWORD || '').trim().length > 0) {
    return { configured: true, source: 'env' };
  }
  if (storeCache.passwordHash && storeCache.passwordSalt) {
    return { configured: true, source: 'claimed' };
  }
  return { configured: false, source: 'unclaimed' };
}

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * One-time first-run workspace password claim when SAAED_AUTH_PASSWORD env var is unset.
 * Locks automatically once claimed or whenever SAAED_AUTH_PASSWORD is configured.
 */
export function bootstrapWorkspacePassword(newPassword: string): { ok: boolean; error?: string } {
  const state = isAuthConfigured();
  if (state.configured) {
    return { ok: false, error: 'Workspace authentication is already configured.' };
  }
  const pwd = String(newPassword || '');
  if (pwd.length < 8 || pwd.length > 128) {
    return { ok: false, error: 'Password must be between 8 and 128 characters.' };
  }
  const saltHex = crypto.randomBytes(16).toString('hex');
  storeCache.passwordSalt = saltHex;
  storeCache.passwordHash = hashPassword(pwd, saltHex);
  storeCache.claimedAt = new Date().toISOString();
  saveAuthStore();
  return { ok: true };
}

export function verifyWorkspacePassword(
  email: string,
  password: string,
  clientKey: string
): { ok: boolean; status: number; error?: string; user?: AuthSessionUser } {
  const now = Date.now();
  const bucketKey = `${clientKey}:${email.toLowerCase()}`;
  const bucket = failedLoginBuckets.get(bucketKey);
  if (bucket && bucket.lockUntilMs > now) {
    const secs = Math.ceil((bucket.lockUntilMs - now) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Too many failed sign-in attempts. Please retry in ${secs}s.`,
    };
  }

  const user = findAuthUserByEmail(email);
  const envPwd = (process.env.SAAED_AUTH_PASSWORD || '').trim();
  const isProd = process.env.NODE_ENV === 'production';
  const towingPwd = (process.env.SAAED_TOWING_PASSWORD || (isProd ? '' : 'Towing@2026')).trim();
  const pwd = String(password || '');

  let validPassword = false;
  if (user?.role === 'towing_manager' && towingPwd.length > 0 && safeEqualStrings(pwd, towingPwd)) {
    validPassword = true;
  } else if (envPwd.length > 0) {
    validPassword = safeEqualStrings(pwd, envPwd);
  } else if (storeCache.passwordHash && storeCache.passwordSalt) {
    const candidateHash = hashPassword(pwd, storeCache.passwordSalt);
    validPassword = safeEqualStrings(candidateHash, storeCache.passwordHash);
  } else if (user?.role !== 'towing_manager') {
    return {
      ok: false,
      status: 412,
      error: 'Workspace password not initialized yet. Complete first-run password setup.',
    };
  }

  if (!user || !validPassword) {
    const nextCount = (bucket?.count || 0) + 1;
    failedLoginBuckets.set(bucketKey, {
      count: nextCount,
      lockUntilMs: nextCount >= 5 ? now + 60_000 : 0,
    });
    return {
      ok: false,
      status: 401,
      error: 'Invalid email or password. Please verify your credentials.',
    };
  }

  failedLoginBuckets.delete(bucketKey);
  return { ok: true, status: 200, user };
}

interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  jti: string;
  exp: number;
}

export function issueSessionToken(user: AuthSessionUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    jti: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + 12 * 3600_000, // 12 hours
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(bodyB64).digest('base64url');
  return `${bodyB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): AuthSessionUser | null {
  if (!token || typeof token !== 'string') return null;
  if (revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [bodyB64, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(bodyB64).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf-8')) as TokenPayload;
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
    if (revokedTokens.has(payload.jti)) return null;
    return findAuthUserByEmail(payload.email) || null;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string | undefined | null): void {
  if (!token) return;
  revokedTokens.add(token);
  const parts = token.split('.');
  if (parts.length === 2) {
    try {
      const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf-8')) as TokenPayload;
      if (payload?.jti) revokedTokens.add(payload.jti);
    } catch {
      // ignore malformed
    }
  }
  if (revokedTokens.size > 5000) {
    revokedTokens.clear();
  }
}

// ============================================================================
// Partner X-Api-Key Management (show-once rotation, hashed at rest, timingSafeEqual)
// ============================================================================

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf-8').digest('hex');
}

export function getPartnerKeyMeta(): PartnerKeySummary {
  const envKey = (process.env.PROVIDER_API_KEY || '').trim();
  if (storeCache.partnerKeyHash) {
    return {
      configured: true,
      source: 'rotated',
      prefix: storeCache.partnerKeyPrefix || 'saaed_live_****',
      rotatedAt: storeCache.partnerKeyRotatedAt || null,
      rotatedBy: storeCache.partnerKeyRotatedBy || null,
    };
  }
  if (envKey) {
    return {
      configured: true,
      source: 'env',
      prefix: `${envKey.slice(0, 8)}****`,
      rotatedAt: null,
      rotatedBy: 'Environment Secret',
    };
  }
  return {
    configured: false,
    source: 'unconfigured',
    prefix: null,
    rotatedAt: null,
    rotatedBy: null,
  };
}

export function rotatePartnerApiKey(actor: string): { plaintextKey: string; meta: PartnerKeySummary } {
  const plaintextKey = `saaed_live_${crypto.randomBytes(24).toString('hex')}`;
  storeCache.partnerKeyHash = sha256Hex(plaintextKey);
  storeCache.partnerKeyPrefix = `${plaintextKey.slice(0, 15)}••••`;
  storeCache.partnerKeyRotatedAt = new Date().toISOString();
  storeCache.partnerKeyRotatedBy = String(actor || 'System Administrator').slice(0, 64);
  saveAuthStore();
  return { plaintextKey, meta: getPartnerKeyMeta() };
}

export function verifyPartnerApiKey(provided: string): { ok: boolean; reason?: string } {
  const key = String(provided || '').trim();
  if (storeCache.partnerKeyHash) {
    if (!key) return { ok: false, reason: 'Missing X-Api-Key header' };
    return safeEqualStrings(sha256Hex(key), storeCache.partnerKeyHash)
      ? { ok: true }
      : { ok: false, reason: 'Invalid or revoked X-Api-Key' };
  }
  const envKey = (process.env.PROVIDER_API_KEY || '').trim();
  if (envKey) {
    if (!key) return { ok: false, reason: 'Missing X-Api-Key header' };
    return safeEqualStrings(key, envKey)
      ? { ok: true }
      : { ok: false, reason: 'Invalid X-Api-Key' };
  }
  // Open sandbox fallback only when neither env key nor rotated key is configured yet
  return { ok: true };
}
