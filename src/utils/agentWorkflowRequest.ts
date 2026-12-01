interface AgentWorkflowRequestInput {
  sessionId: string | null;
  userHypothesis: string;
  provider: string;
  modelId: string;
  modelConfig: object;
  evidenceSnapshot?: Record<string, unknown>;
}

/**
 * AI evidence is assembled server-side from the confirmed MongoDB session and
 * the server-owned domain schema. The browser sends session identity and model routing only;
 * lineage is resolved from MongoDB and never enters model evidence.
 */
export function buildAgentWorkflowRequest({
  sessionId,
  userHypothesis,
  provider,
  modelId,
  modelConfig,
  evidenceSnapshot,
}: AgentWorkflowRequestInput) {
  return {
    session_id: sessionId,
    user_hypothesis: userHypothesis.trim(),
    provider,
    llm_config: { ...modelConfig, model_id: modelId },
    ...(evidenceSnapshot && Object.keys(evidenceSnapshot).length ? { evidence_snapshot: evidenceSnapshot } : {}),
  };
}
