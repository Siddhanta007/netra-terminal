// Typed localStorage helpers — namespaced under 'netra_', JSON-encoded, and error-safe.

export const loadState = <T>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem('netra_' + key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};

export const saveState = (key: string, val: unknown): void => {
  try {
    localStorage.setItem('netra_' + key, JSON.stringify(val));
  } catch (err) {
    if (import.meta.env.DEV) {
      console.warn('[storage] Failed to persist key:', key, err);
    }
  }
};

const safeUser = (userId: string): string => encodeURIComponent(userId.trim().toLowerCase());

export const loadUserState = <T>(userId: string, key: string, fallback: T): T => {
  if (!userId) return fallback;
  try {
    const value = localStorage.getItem(`netra_user_${safeUser(userId)}_${key}`);
    return value ? JSON.parse(value) as T : fallback;
  } catch {
    return fallback;
  }
};

export const saveUserState = (userId: string, key: string, value: unknown): void => {
  if (!userId) return;
  try {
    localStorage.setItem(`netra_user_${safeUser(userId)}_${key}`, JSON.stringify(value));
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[storage] Failed to persist user state:', key, err);
  }
};

export const clearUserState = (userId: string): void => {
  if (!userId) return;
  const prefix = `netra_user_${safeUser(userId)}_`;
  Object.keys(localStorage).filter((key) => key.startsWith(prefix)).forEach((key) => localStorage.removeItem(key));
};

export const persistedUserId = (): string => {
  const session = loadState<{ userName?: string } | null>('session', null);
  return session?.userName || '';
};
