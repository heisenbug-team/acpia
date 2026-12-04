/**
 * Authentication storage & JWT inspection helpers for VERITAS Police Console.
 * Migrates legacy `acpia_token` / `acpia_user` keys into `veritas_token` / `veritas_user`
 * without breaking existing sessions.
 */

const TOKEN_KEY = "veritas_token";
const USER_KEY = "veritas_user";
const LEGACY_TOKEN_KEY = "acpia_token";
const LEGACY_USER_KEY = "acpia_user";

export interface AuthUser {
  id?: string;
  username: string;
  role: string;
  /** Accredited home country (ISO alpha-2) or "GLOBAL" for the cross-border desk. */
  jurisdiction_code?: string;
  agency?: string | null;
  is_global_desk?: boolean;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export function migrateLegacyAuthStorage(): void {
  if (typeof window === "undefined") return;
  try {
    const legacyToken = localStorage.getItem(LEGACY_TOKEN_KEY);
    const legacyUser = localStorage.getItem(LEGACY_USER_KEY);
    if (legacyToken && !localStorage.getItem(TOKEN_KEY)) {
      localStorage.setItem(TOKEN_KEY, legacyToken);
    }
    if (legacyUser && !localStorage.getItem(USER_KEY)) {
      localStorage.setItem(USER_KEY, legacyUser);
    }
    if (legacyToken) localStorage.removeItem(LEGACY_TOKEN_KEY);
    if (legacyUser) localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    // ignore storage access issues
  }
}

export function getAuthToken(): string {
  if (typeof window === "undefined") return "";
  migrateLegacyAuthStorage();
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function getAuthHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function getAuthUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  migrateLegacyAuthStorage();
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    const token = localStorage.getItem(TOKEN_KEY);
    if (token && !parsed.id) {
      const payload = decodeJwtPayload(token);
      if (payload?.sub) parsed.id = String(payload.sub);
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuthSession(
  token: string,
  user: { username: string; role: string; jurisdiction_code?: string; agency?: string | null; is_global_desk?: boolean },
): void {
  if (typeof window === "undefined") return;
  const payload = decodeJwtPayload(token);
  const fullUser: AuthUser = {
    id: payload?.sub ? String(payload.sub) : undefined,
    username: user.username,
    role: user.role,
    jurisdiction_code: user.jurisdiction_code || (payload?.jur ? String(payload.jur) : "GLOBAL"),
    agency: user.agency ?? null,
    is_global_desk: user.is_global_desk ?? (user.jurisdiction_code || "GLOBAL") === "GLOBAL",
  };
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(fullUser));
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  localStorage.removeItem(LEGACY_USER_KEY);
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  localStorage.removeItem(LEGACY_USER_KEY);
  try {
    // Clear cached revealed URLs for the ended session
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith("veritas_revealed_")) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
}
