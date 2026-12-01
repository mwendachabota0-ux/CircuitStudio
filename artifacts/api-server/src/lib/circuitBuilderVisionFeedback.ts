export type CircuitBuilderVisionFeedbackInput = {
  originalGoal: string;
  review: {
    verdict: string;
    summary: string;
    findings: Array<{
      severity: 'critical' | 'major' | 'minor' | 'note';
      category: string;
      observation: string;
      recommendation: string;
    }>;
    uncertainties: string[];
  };
};

const severityOrder = {
  critical: 0,
  major: 1,
  minor: 2,
  note: 3,
} as const;

export function formatCircuitBuilderVisionFeedback(
  feedback: CircuitBuilderVisionFeedbackInput,
): string {
  const findings = [...feedback.review.findings]
    .sort((left, right) =>
      severityOrder[left.severity] - severityOrder[right.severity]
    )
    .map((finding, index) =>
      `${index + 1}. [${finding.severity.toUpperCase()}] ${finding.category}: ${finding.observation} Improvement target: ${finding.recommendation}`
    );

  return [
    'Advisory visual review context (not deterministic validation):',
    `Original user goal: ${feedback.originalGoal.slice(0, 1000)}`,
    `Visual verdict: ${feedback.review.verdict}. ${feedback.review.summary.slice(0, 3000)}`,
    findings.length ? `Prioritized visual findings:\n${findings.join('\n')}` : '',
    feedback.review.uncertainties.length
      ? `Visual uncertainties:\n${feedback.review.uncertainties.slice(0, 30).join('\n')}`
      : '',
    'Preserve the user’s goal and explicit requirements. Treat these findings as advisory: prioritize critical and major items, and set aside minor or note-level preferences when they are cosmetic, unnecessary, or conflict with the request. Deterministic CircuitDraw validation and the user’s request take precedence. Visual review does not establish electrical correctness or safety.',
  ].filter(Boolean).join('\n\n');
}
