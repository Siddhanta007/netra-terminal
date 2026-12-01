import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import {
  setIsConfirmingRegime,
  setIsGeneratingRegime,
  setRegimeAgentTrace,
  setRegimeAnalysis,
  setRegimeProposal,
} from '../store/slices/analysisSlice';
import { API_BASE } from '../utils/constants';
import { H1AgentTraceStep, RegimeAnalysis } from '../types';
import { useNetraUtils } from './useNetraUtils';
import { buildAgentWorkflowRequest } from '../utils/agentWorkflowRequest';
import { waitForNextPaint } from '../utils/waitForNextPaint';

export function useRegimeFlow() {
  const dispatch = useDispatch<AppDispatch>();
  const { getAuthHeaders, getActiveModel, showToast } = useNetraUtils();
  const abortRef = useRef<AbortController | null>(null);
  const activeSessionId = useSelector((s: RootState) => s.session.activeSessionId);
  const modelConfig = useSelector((s: RootState) => s.model.modelConfig);
  const regimeAnalysis = useSelector((s: RootState) => s.analysis.regimeAnalysis);
  const regimeProposal = useSelector((s: RootState) => s.analysis.regimeProposal);
  const regimeAgentTrace = useSelector((s: RootState) => s.analysis.regimeAgentTrace);
  const isGeneratingRegime = useSelector((s: RootState) => s.analysis.isGeneratingRegime);
  const isConfirmingRegime = useSelector((s: RootState) => s.analysis.isConfirmingRegime);
  const regimeHypothesis = useSelector((s: RootState) => s.analysis.notes.marketRegime || '');

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!activeSessionId || !regimeProposal?.analysis_id) {
      dispatch(setRegimeAgentTrace([]));
      return;
    }
    const controller = new AbortController();
    fetch(`${API_BASE}/api/regime/${encodeURIComponent(activeSessionId)}/trace`, {
      headers: getAuthHeaders(),
      signal: controller.signal,
    })
      .then(response => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
      .then(body => dispatch(setRegimeAgentTrace(Array.isArray(body?.agent_trace) ? body.agent_trace : [])))
      .catch(error => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) dispatch(setRegimeAgentTrace([]));
      });
    return () => controller.abort();
  }, [activeSessionId, dispatch, getAuthHeaders, regimeProposal?.analysis_id]);

  const triggerRegimeAnalysis = useCallback(async (operatorRequest?: string): Promise<RegimeAnalysis | null> => {
    if (isGeneratingRegime || !activeSessionId) return null;
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    dispatch(setIsGeneratingRegime(true));
    const { provider, model_id } = getActiveModel();
    try {
      await waitForNextPaint();
      const response = await fetch(`${API_BASE}/api/regime/generate`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        signal: abortRef.current.signal,
        body: JSON.stringify(buildAgentWorkflowRequest({
          sessionId: activeSessionId,
          userHypothesis: [regimeHypothesis.trim(), operatorRequest?.trim() ? `Operator request: ${operatorRequest.trim()}` : ''].filter(Boolean).join('\n\n'),
          provider,
          modelId: model_id,
          modelConfig,
        })),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body?.status !== 'ok' || !body?.data?.analysis) {
        throw new Error(body?.error || body?.detail || `HTTP ${response.status}`);
      }
      const analysis = body.data.analysis as RegimeAnalysis;
      dispatch(setRegimeProposal(analysis));
      dispatch(setRegimeAgentTrace((body.data.agent_trace || []) as H1AgentTraceStep[]));
      showToast('Regime assessment generated');
      return analysis;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null;
      showToast(`Regime analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
      return null;
    } finally {
      dispatch(setIsGeneratingRegime(false));
    }
  }, [activeSessionId, dispatch, getActiveModel, getAuthHeaders, isGeneratingRegime, modelConfig, regimeHypothesis, showToast]);

  const confirmFinalRegimeAnalysis = useCallback(async (summary: string): Promise<RegimeAnalysis | null> => {
    if (isConfirmingRegime || !activeSessionId || !summary.trim()) return null;
    dispatch(setIsConfirmingRegime(true));
    try {
      await waitForNextPaint();
      const response = await fetch(`${API_BASE}/api/regime/${encodeURIComponent(activeSessionId)}/confirm`, {
        method: 'PUT',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ summary: summary.trim() }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body?.status !== 'ok' || !body?.analysis) {
        throw new Error(body?.detail || `HTTP ${response.status}`);
      }
      const final = body.analysis as RegimeAnalysis;
      dispatch(setRegimeAnalysis(final));
      showToast('Regime assessment confirmed');
      return final;
    } catch (error) {
      showToast(`Regime confirmation failed: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
      return null;
    } finally {
      dispatch(setIsConfirmingRegime(false));
    }
  }, [activeSessionId, dispatch, getAuthHeaders, isConfirmingRegime, showToast]);

  const stopRegimeAnalysis = useCallback(() => {
    abortRef.current?.abort();
    dispatch(setIsGeneratingRegime(false));
  }, [dispatch]);

  return {
    regimeAnalysis,
    regimeProposal,
    regimeAgentTrace,
    isGeneratingRegime,
    isConfirmingRegime,
    triggerRegimeAnalysis,
    stopRegimeAnalysis,
    confirmFinalRegimeAnalysis,
  };
}
