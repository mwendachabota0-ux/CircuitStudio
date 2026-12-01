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
): CircuitBuilderReviewLoopSession['visionLearningStatus'] | undefined {
  if (verdict === 'good' || verdict === 'excellent') return 'awaiting-apply';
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
  const learningAuthorization =
    typeof value.visionLearningAuthorization === 'string' &&
      value.visionLearningAuthorization.length > 0 &&
      value.visionLearningAuthorization.length <= 4_000
    ? value.visionLearningAuthorization
    : undefined;
  const savedStatus = learningStatuses.find(
    (status) => status === value.visionLearningStatus,
  );
  const eligibleForLearning = verdict === 'good' || verdict === 'excellent';
  const legacyInProgressStatus = !learningAuthorization &&
    (savedStatus === 'saving' || savedStatus === 'error');
  const legacyConsentStatus = verdict === 'excellent'
    ? 'awaiting-apply'
    : 'awaiting-consent';
  const visionLearningStatus = savedStatus === 'saving' && learningAuthorization
    ? 'awaiting-consent'
    : legacyInProgressStatus && eligibleForLearning
      ? legacyConsentStatus
      : savedStatus ?? getInitialVisionLearningStatus(verdict);
  return {
    ...(reviewId ? { visionReviewId: reviewId } : {}),
    ...(learningAuthorization
      ? { visionLearningAuthorization: learningAuthorization }
      : {}),
    ...(visionLearningStatus ? { visionLearningStatus } : {}),
    ...(learningAuthorization && typeof value.visionLearningError === 'string'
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
  const visualFeedback = [
    `Visual verdict: ${revision.verdict}. ${revision.summary.slice(0, 1600)}`,
    revision.findings.length
      ? `Prioritized visual findings:\n${revision.findings
          .slice(0, 12)
          .map((finding, index) =>
            `${index + 1}. [${finding.severity.toUpperCase()}] ${finding.category.slice(0, 120)}: ${finding.observation.slice(0, 500)} Improvement target: ${finding.recommendation.slice(0, 500)}`,
          )
          .join('\n')}`
      : '',
    revision.uncertainties.length
      ? `Visual uncertainties:\n${revision.uncertainties
          .slice(0, 8)
          .map((item) => item.slice(0, 300))
          .join('\n')}`
      : '',
  ].filter(Boolean).join('\n\n').slice(0, 9000);
  return {
    message: [
      'Revise the current CircuitSpec using the following advisory visual feedback from the Playground review flow.',
      `Original goal: ${originalGoal}`,
      'Preserve the goal, explicit requirements, component identities, and stated values. Address material visual findings where they warrant a change; minor or note-level preferences may be set aside when cosmetic or unnecessary.',
      visualFeedback,
      'Return a complete CircuitSpec for a new staged proposal. Do not apply it to the workbench. Visual review is not electrical validation or safety certification.',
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
