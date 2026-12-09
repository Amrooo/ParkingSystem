import type { AuthSessionUser } from '../types/parkingHub';

const SESSION_STORAGE_KEY = 'saaed_auth_session_v1';

interface StoredAuthSession {
  token: string;
  user: AuthSessionUser;
}

let inMemoryAccessToken: string | null = null;
let inMemoryUser: AuthSessionUser | null = null;

function hydrateFromStorage(): void {
  if (inMemoryAccessToken && inMemoryUser) return;
  if (typeof window === 'undefined') return;
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      const raw = store.getItem(SESSION_STORAGE_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
      if (typeof parsed?.token === 'string' && parsed.token && parsed?.user?.email) {
        inMemoryAccessToken = parsed.token;
        inMemoryUser = parsed.user;
        return;
      }
    } catch {
      // ignore storage errors (private browsing / corrupted entry)
    }
  }
}

// Hydrate immediately on module load so mobile/tablet OS tab reloads (e.g. after camera capture) keep the inspector signed in
hydrateFromStorage();

export function setAuthSession(token: string, user: AuthSessionUser): void {
  inMemoryAccessToken = token;
  inMemoryUser = user;
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify({ token, user });
    try {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, serialized);
    } catch {
      // ignore
    }
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, serialized);
    } catch {
      // ignore
    }
  }
}

export function clearAuthSession(): void {
  inMemoryAccessToken = null;
  inMemoryUser = null;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export function getAuthToken(): string | null {
  hydrateFromStorage();
  return inMemoryAccessToken;
}

export function getAuthUserSession(): AuthSessionUser | null {
  hydrateFromStorage();
  return inMemoryUser;
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  hydrateFromStorage();
  const headers = new Headers(init.headers || {});
  if (inMemoryAccessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }
  return fetch(input, {
    ...init,
    headers,
  });
}
