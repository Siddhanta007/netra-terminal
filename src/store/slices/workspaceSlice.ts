import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { WorkspaceManifest } from '../api/netraApi';

interface WorkspaceState {
  hydrated: boolean;
  manifest: WorkspaceManifest | null;
}

const initialState: WorkspaceState = { hydrated: false, manifest: null };

const workspaceSlice = createSlice({
  name: 'workspace',
  initialState,
  reducers: {
    hydrateWorkspace(state, action: PayloadAction<WorkspaceManifest>) {
      state.manifest = action.payload;
      state.hydrated = true;
    },
    clearWorkspace(state) {
      state.manifest = null;
      state.hydrated = false;
    },
  },
});

export const { hydrateWorkspace, clearWorkspace } = workspaceSlice.actions;
export default workspaceSlice.reducer;
