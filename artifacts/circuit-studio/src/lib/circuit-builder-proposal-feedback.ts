import type { CircuitBuildChatInput } from '@workspace/api-client-react';

type CircuitProposal = NonNullable<CircuitBuildChatInput['currentSpec']>;
type CircuitHistory = NonNullable<CircuitBuildChatInput['history']>;

export function buildCircuitProposalCorrectionRequest(input: {
  proposal: CircuitProposal;
  originalRequest: string;
  validationFindings: readonly string[];
  additionalFeedback: string;
  history: CircuitHistory;
  brief: CircuitBuildChatInput['brief'];
}): CircuitBuildChatInput {
  const findings = input.validationFindings
    .slice(0, 12)
    .map((finding, index) => `${index + 1}. ${finding.slice(0, 500)}`);
  const originalRequest = input.originalRequest.trim().slice(0, 1500) ||
    input.proposal.title.slice(0, 200);
  const additionalFeedback = input.additionalFeedback.trim().slice(0, 1500);
  const message = [
    'Revise the current staged CircuitSpec because it failed the drawing check. This correction is approved; return a complete corrected CircuitSpec as a fenced JSON block.',
    `Original request: ${originalRequest}`,
    findings.length
      ? `Blocking CircuitDraw findings:\n${findings.join('\n')}`
      : 'The user requested a correction to this staged CircuitSpec.',
    additionalFeedback
      ? `Additional user feedback:\n${additionalFeedback}`
      : '',
    'Fix every listed drawing-check error. Preserve the original goal, explicit requirements, intended connections, component identities, and stated values. Do not invent part numbers, ratings, or missing requirements. Keep the proposal staged for review; do not claim it has been applied, simulated, or proven safe.',
  ].filter(Boolean).join('\n\n').slice(0, 10_000);

  return {
    message,
    mode: 'build',
    currentSpec: input.proposal,
    history: input.history,
    brief: input.brief,
  };
}
