import type { CircuitVisionReview } from '@workspace/api-client-react';
import { prioritizeVisionFindings } from '../lib/circuit-builder-vision';

type CircuitVisionReportProps = {
  review: CircuitVisionReview;
  model?: string;
  testId?: string;
};

function getVerdictLabel(verdict: CircuitVisionReview['verdict']): string {
  switch (verdict) {
    case 'bad':
      return 'Visual review: Bad';
    case 'good':
    case 'needs_improvement':
      return 'Visual review: Good';
    case 'excellent':
      return 'Visual review: Excellent';
    case 'uncertain':
      return 'Visual review: Uncertain';
  }
}

export function CircuitVisionReport({
  review,
  model,
  testId = 'panel-groq-vision-report',
}: CircuitVisionReportProps) {
  return (
    <div className="builder-chat__vision-report" data-testid={testId}>
      <div className="builder-chat__vision-report-heading">
        <strong>{getVerdictLabel(review.verdict)}</strong>
        {import.meta.env.DEV && model && <span>{model}</span>}
      </div>
      <p>{review.summary}</p>
      <dl className="builder-chat__vision-scores">
        {([
          ['Readability', review.scores.readability],
          ['Layout and spacing', review.scores.layout_and_spacing],
          ['Electrical conventions', review.scores.electrical_conventions],
          ['Connection clarity', review.scores.connection_clarity],
          ['Overall finish', review.scores.overall_finish],
        ] as const).map(([label, score]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{score}/5</dd>
          </div>
        ))}
      </dl>
      {review.strengths.length > 0 && (
        <div>
          <strong>Strengths</strong>
          <ul>
            {review.strengths.map((item, index) => (
              <li key={`vision-strength-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {review.findings.length > 0 && (
        <div>
          <strong>Visual findings</strong>
          <ul>
            {prioritizeVisionFindings(review.findings).map((item, index) => (
              <li key={`vision-finding-${index}`}>
                <b>{item.severity} · {item.category}:</b> {item.observation}
                {item.recommendation && <span> Recommendation: {item.recommendation}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {review.uncertainties.length > 0 && (
        <div>
          <strong>Uncertainties</strong>
          <ul>
            {review.uncertainties.map((item, index) => (
              <li key={`vision-uncertainty-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="builder-chat__review-loop-note">
        This is visual feedback only. It does not override CircuitDraw findings or establish electrical correctness, simulation, or safety.
      </p>
      {review.verdict === 'bad' && (
        <p className="builder-chat__vision-blocked" role="status" data-testid="status-vision-blocks-apply">
          Apply is blocked by this visual verdict. You can still ask Gemini for a staged revision; CircuitDraw will check it independently.
        </p>
      )}
      {review.verdict === 'uncertain' && (
        <p className="builder-chat__review-loop-note" data-testid="status-vision-uncertain">
          This uncertain visual result does not block Apply. CircuitDraw validation is still required.
        </p>
      )}
    </div>
  );
}
