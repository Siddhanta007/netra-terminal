import type { Middleware } from '@reduxjs/toolkit';
import { API_BASE } from '../../utils/constants';
import { getAccessToken } from '../../utils/authToken';
import { persistedUserId } from '../../utils/storage';
import type { RootState } from '..';
import { hydrateWorkspace } from '../slices/workspaceSlice';
import { netraApi } from '../api/netraApi';

let timer: ReturnType<typeof setTimeout> | null = null;
let pending: { preferences?: Record<string, unknown>; active?: Record<string, unknown> } = {};

function mergePatch(next: typeof pending) {
  pending = {
    preferences: { ...(pending.preferences || {}), ...(next.preferences || {}) },
    active: { ...(pending.active || {}), ...(next.active || {}) },
  };
}

async function flush(storeApi: Parameters<Middleware>[0]) {
  const body = pending;
  pending = {};
  const revision = (storeApi.getState() as RootState).workspace.manifest?.revision;
  const token = getAccessToken();
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (import.meta.env.DEV && !token) {
      const userId = persistedUserId();
      if (userId) headers['X-User'] = userId;
    }
    const patchResponse = await fetch(`${API_BASE}/api/me/preferences`, {
      method: 'PATCH',
      credentials: 'include',
      headers,
      body: JSON.stringify({ ...body, expected_revision: revision }),
    });
    if (patchResponse.status === 409) {
      storeApi.dispatch(netraApi.util.invalidateTags(['Workspace']));
      return;
    }
    if (!patchResponse.ok) return;
    const latest = await patchResponse.json() as Parameters<typeof hydrateWorkspace>[0];
    storeApi.dispatch(hydrateWorkspace(latest));
  } catch {
    // Local user-scoped persistence remains the offline fallback. The next
    // preference/pointer change retries synchronization.
  }
}

export const workspaceSyncMiddleware: Middleware = (storeApi) => (next) => (action) => {
  const result = next(action);
  if (!(storeApi.getState() as RootState).session.session?.userName) {
    if (timer) clearTimeout(timer);
    timer = null;
    pending = {};
    return result;
  }
  const typed = action as { type: string; payload?: unknown };
  if (typed.type === 'session/setActiveSessionId') {
    mergePatch({ active: { pinaka_session_id: typed.payload ?? null } });
  } else if (typed.type === 'chat/setChatId') {
    mergePatch({ active: { maya_chat_id: typed.payload ?? null } });
  } else if (typed.type === 'ui/setDarkMode') {
    mergePatch({ preferences: { theme: typed.payload ? 'dark' : 'light' } });
  } else {
    return result;
  }
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { void flush(storeApi); }, 600);
  return result;
};
