import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE } from '../../utils/constants';
import { getAccessToken } from '../../utils/authToken';
import { persistedUserId } from '../../utils/storage';

export interface WorkspaceManifest {
  user_id: string;
  preferences: { theme: string; compact_mode: boolean; reduced_motion: boolean };
  active: Record<string, string | null>;
  revision: number;
  updated_at?: string | null;
}

export interface BootstrapResponse {
  identity: {
    user_id: string;
    role: string;
    allowed_pages: string[];
    allowed_teams: string[];
    allowed_tiers: string[];
  };
  workspace: WorkspaceManifest;
}

export const netraApi = createApi({
  reducerPath: 'netraApi',
  baseQuery: fetchBaseQuery({
    baseUrl: API_BASE,
    credentials: 'include',
    prepareHeaders: (headers) => {
      const token = getAccessToken();
      if (token) headers.set('authorization', `Bearer ${token}`);
      if (import.meta.env.DEV && !token) {
        const userId = persistedUserId();
        if (userId) headers.set('x-user', userId);
      }
      return headers;
    },
  }),
  tagTypes: ['Workspace'],
  endpoints: (builder) => ({
    getBootstrap: builder.query<BootstrapResponse, void>({
      query: () => '/api/me/bootstrap',
      providesTags: ['Workspace'],
    }),
    updateWorkspace: builder.mutation<WorkspaceManifest, Partial<Pick<WorkspaceManifest, 'preferences' | 'active'>> & { expected_revision?: number }>({
      query: (body) => ({ url: '/api/me/preferences', method: 'PATCH', body }),
      invalidatesTags: ['Workspace'],
    }),
  }),
});

export const { useGetBootstrapQuery, useUpdateWorkspaceMutation } = netraApi;
