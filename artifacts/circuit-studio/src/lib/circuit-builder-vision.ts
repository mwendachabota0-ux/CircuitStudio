import type {
  CircuitBuildChatInput,
  CircuitBuilderReviewLoopSession,
  CircuitVisionReview,
} from '@workspace/api-client-react';

const severityOrder: Record<CircuitVisionReview['findings'][number]['severity'], number> = {
  critical: 0,
  major: 1,
  minor: 2,
  note: 3,
};

const learningStatuses = [
  'awaiting-apply',
  'awaiting-consent',
  'saving',
  'saved',
  'declined',
  'error',
] as const;

export function prioritizeVisionFindings(
  findings: CircuitVisionReview['findings'],
): CircuitVisionReview['findings'] {
  return [...findings].sort(
    (left, right) => severityOrder[left.severity] - severityOrder[right.severity],
  );
}

export function canApplyCircuitProposal(
  circuitDrawValid: boolean,
  verdict?: string | null,
): boolean {
  return circuitDrawValid && verdict !== 'bad';
}

export function getInitialVisionLearningStatus(
  verdict: string | undefined,
  hasLearningToken: boolean,
): CircuitBuilderReviewLoopSession['visionLearningStatus'] | undefined {
  if (verdict === 'excellent') return hasLearningToken ? 'saving' : 'error';
  if (verdict === 'good' || verdict === 'needs_improvement') return 'awaiting-apply';
  return undefined;
}

export function normalizeVisionLearningFields(
  value: Record<string, unknown>,
  verdict?: string,
): Partial<CircuitBuilderReviewLoopSession> {
  const reviewId = typeof value.visionReviewId === 'string' &&
      /^[0-9a-f-]{36}$/i.test(value.visionReviewId)
    ? value.visionReviewId
    : undefined;
  const learningToken = typeof value.visionLearningToken === 'string' &&
      value.visionLearningToken.length > 0 &&
      value.visionLearningToken.length <= 12_000
    ? value.visionLearningToken
    : undefined;
  const savedStatus = learningStatuses.find(
    (status) => status === value.visionLearningStatus,
  );
  const visionLearningStatus = savedStatus ??
    getInitialVisionLearningStatus(verdict, Boolean(learningToken));
  return {
    ...(reviewId ? { visionReviewId: reviewId } : {}),
    ...(learningToken ? { visionLearningToken: learningToken } : {}),
    ...(visionLearningStatus ? { visionLearningStatus } : {}),
    ...(typeof value.visionLearningError === 'string'
      ? { visionLearningError: value.visionLearningError.slice(0, 1000) }
      : {}),
  };
}

export function buildVisionRevisionRequest(input: {
  proposal: CircuitBuildChatInput['currentSpec'];
  originalGoal: string;
  review: CircuitVisionReview;
  history: NonNullable<CircuitBuildChatInput['history']>;
  brief: CircuitBuildChatInput['brief'];
}): CircuitBuildChatInput {
  const originalGoal = input.originalGoal.trim().slice(0, 1000);
  const revision = {
    ...input.review,
    findings: prioritizeVisionFindings(input.review.findings),
  };
  return {
    message: [
      'Revise this staged circuit proposal using the visual review as advisory, prioritized context.',
      'Respect the original goal and all stated requirements. Address material visual findings where they warrant a change; minor styling notes may be set aside.',
      'Return a new staged proposal for review. Do not apply it to the workbench.',
    ].join(' '),
    mode: 'build',
    currentSpec: input.proposal,
    history: input.history,
    brief: input.brief,
    visionFeedback: {
      originalGoal,
      review: revision,
    },
  };
}
