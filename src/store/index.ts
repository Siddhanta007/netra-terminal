// Redux store — combines every feature slice and wires the localStorage persistence middleware.

import { configureStore } from '@reduxjs/toolkit';
import { localStorageMiddleware } from './middleware/localStorageMiddleware';
import uiReducer from './slices/uiSlice';
import modelReducer from './slices/modelSlice';
import analysisReducer from './slices/analysisSlice';
import chatReducer from './slices/chatSlice';
import logsReducer from './slices/logsSlice';
import sessionReducer from './slices/sessionSlice';
import sessionRegistryReducer from './slices/sessionRegistrySlice';
import workspaceReducer from './slices/workspaceSlice';
import { netraApi } from './api/netraApi';
import { workspaceSyncMiddleware } from './middleware/workspaceSyncMiddleware';

export const store = configureStore({
  reducer: {
    ui: uiReducer,
    model: modelReducer,
    analysis: analysisReducer,
    chat: chatReducer,
    logs: logsReducer,
    session: sessionReducer,
    sessionRegistry: sessionRegistryReducer,
    workspace: workspaceReducer,
    [netraApi.reducerPath]: netraApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(localStorageMiddleware, workspaceSyncMiddleware, netraApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export default store;
