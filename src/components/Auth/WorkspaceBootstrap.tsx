import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../store';
import { useGetBootstrapQuery } from '../../store/api/netraApi';
import { hydrateWorkspace } from '../../store/slices/workspaceSlice';
import { setActiveSessionId } from '../../store/slices/sessionSlice';

export function WorkspaceBootstrap() {
  const dispatch = useDispatch<AppDispatch>();
  const userId = useSelector((state: RootState) => state.session.session?.userName);
  const { data } = useGetBootstrapQuery(undefined, { skip: !userId });

  useEffect(() => {
    if (!data || data.identity.user_id !== userId?.toLowerCase()) return;
    dispatch(hydrateWorkspace(data.workspace));
    // The active route owns light/dark appearance. Hydrating preferences must
    // not repaint the header or repeatedly restore an old session on theme changes.
    const sessionId = data.workspace.active.pinaka_session_id;
    if (sessionId) dispatch(setActiveSessionId(sessionId));
  }, [data, dispatch, userId]);

  return null;
}
