type AnyRecord = Record<string, unknown>;

const record = (value: unknown): AnyRecord => value && typeof value === 'object' && !Array.isArray(value) ? value as AnyRecord : {};
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const list = (value: unknown) => Array.isArray(value) ? value.map(item => text(item)).filter(Boolean) : [];
const bullets = (heading: string, values: unknown) => {
  const items = list(values);
  return items.length ? `**${heading}**\n${items.map(item => `- ${item}`).join('\n')}` : '';
};

export function prepareAIJournalOutput(name: string, value: unknown, trace?: unknown) {
  const output = record(value);
  const assessment = record(output.assessment);
  let summary = text(output.summary);
  let details: string[] = [];

  if (name === 'Context') {
    const structural = record(output.structural_view);
    const objective = record(output.objective);
    const pullback = record(output.pullback_magnet);
    const alternative = record(output.alternative);
    const verdict = text(assessment.verdict);
    const direction = text(structural.direction);
    const condition = text(structural.condition);
    summary = text(output.summary) || [verdict, direction, condition].filter(Boolean).join(' · ');
    details = [
      text(output.expected_path) && `**Expected path**\n${text(output.expected_path)}`,
      text(objective.identity) && `**Objective**\n${[text(objective.identity), text(objective.condition)].filter(Boolean).join(' — ')}`,
      text(pullback.identity) && `**Pullback reference**\n${[text(pullback.identity), text(pullback.condition)].filter(Boolean).join(' — ')}`,
      bullets('Confirmation conditions', output.confirmation_conditions),
      bullets('Invalidation conditions', output.invalidation_conditions),
      text(alternative.claim) && `**Alternative**\n${[text(alternative.claim), text(alternative.activation_condition)].filter(Boolean).join(' — ')}`,
    ].filter(Boolean) as string[];
  } else if (name === 'Regime') {
    const htf = record(output.htf_regime);
    const mtf = record(output.mtf_regime);
    const analystHypothesis = text(assessment.analyst_hypothesis);
    if (summary && analystHypothesis && summary === analystHypothesis) summary = '';
    if (list(output.missing_evidence).some(item => /no ai-generated regime assessment/i.test(item))) summary = '';
    summary = summary || [text(htf.auction_state), text(mtf.auction_state), text(output.transition_risk)].filter(value => value && value !== 'Unknown').join(' · ');
    details = [
      text(htf.structural_development) && `**HTF development**\n${text(htf.structural_development)}`,
      text(mtf.structural_development) && `**MTF development**\n${text(mtf.structural_development)}`,
      text(output.transition_risk) && `**Transition risk**\n${text(output.transition_risk)}`,
      bullets('Missing evidence', output.missing_evidence),
    ].filter(Boolean) as string[];
  } else if (name === 'Environment') {
    summary = text(output.summary) || [text(output.cmd || output.command), text(output.state_name), text(output.mapping_status)].filter(Boolean).join(' · ') || 'Environment assessment completed.';
    details = [text(output.hypothesis), text(output.analysis), text(output.synthesis), text(output.relationship_reason), bullets('Confirmation conditions', output.confirmation_conditions), bullets('Invalidation conditions', output.invalidation_conditions)].filter(Boolean) as string[];
  } else if (name === 'Alpha') {
    summary = text(output.summary) || [text(output.stance), text(output.name || output.weapon), text(output.confidence)].filter(Boolean).join(' · ') || 'Alpha assessment completed.';
    details = [text(output.analysis), text(output.plan), text(output.raw_model_response), text(output.entry) && `**Entry** ${text(output.entry)}`, text(output.stop) && `**Stop** ${text(output.stop)}`, text(output.target) && `**Target** ${text(output.target)}`].filter(Boolean) as string[];
  } else {
    summary = summary || text(output.analysis) || text(output.description) || text(output.text) || 'No final assessment was returned. Run this agent again.';
  }

  const finalResponse = [summary, ...details.filter(item => item !== summary)].join('\n\n');
  return {
    response_version: 'MAYA_TERMINAL_RESPONSE_V1',
    final_response: finalResponse,
    reasoning_steps: trace ?? output.agent_trace ?? output.thinking ?? output.reasoning_steps ?? null,
    evidence: output.evidence ?? output.evidence_alignment ?? null,
  };
}

export function responseFirstLine(name: string, value: unknown) {
  if (!value) return `No ${name.toLowerCase()} summary generated yet.`;
  return prepareAIJournalOutput(name, value).final_response.split('\n').find(Boolean) || `No ${name.toLowerCase()} summary generated yet.`;
}
