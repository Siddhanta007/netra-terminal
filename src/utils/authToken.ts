const LEGACY_KEY = 'netra_token';
const SESSION_KEY = 'netra_access_token';

function usableToken(token: string | null): token is string {
  if (!token) return false;
  try {
    const encoded = token.split('.')[1];
    if (!encoded) return false;
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='))) as { exp?: number };
    // Tokens issued before the hardened auth migration had no expiry and must
    // be replaced rather than silently retained.
    return typeof payload.exp === 'number' && payload.exp > Math.floor(Date.now() / 1000) + 5;
  } catch {
    return false;
  }
}

export function getAccessToken(): string | null {
  const current = sessionStorage.getItem(SESSION_KEY);
  if (usableToken(current)) return current;
  if (current) sessionStorage.removeItem(SESSION_KEY);
  // One-time migration: tokens must not survive a browser restart.
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (usableToken(legacy)) {
    sessionStorage.setItem(SESSION_KEY, legacy);
    localStorage.removeItem(LEGACY_KEY);
    return legacy;
  }
  if (legacy) localStorage.removeItem(LEGACY_KEY);
  return null;
}

export function setAccessToken(token: string): void {
  sessionStorage.setItem(SESSION_KEY, token);
  localStorage.removeItem(LEGACY_KEY);
}

export function clearAccessToken(): void {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(LEGACY_KEY);
}
