import assert from "node:assert/strict";
import { test } from "node:test";
import { parseVisionReview } from "../../../../lib/groq-vision-review/src/index.ts";
import { formatCircuitBuilderVisionFeedback } from "./circuitBuilderVisionFeedback.ts";

const scores = {
  readability: 4,
  layout_and_spacing: 4,
  electrical_conventions: 4,
  connection_clarity: 4,
  overall_finish: 4,
};

test("Groq vision verdict parsing accepts Bad, Good, Excellent, and Uncertain", () => {
  for (const verdict of ["bad", "good", "excellent", "uncertain"]) {
    assert.equal(
      parseVisionReview({
        verdict,
        summary: "Visible drawing critique.",
        scores,
        strengths: [],
        findings: [],
        uncertainties: [],
      }).verdict,
      verdict,
    );
  }
});

test("Gemini context prioritizes visual findings and preserves safety boundaries", () => {
  const context = formatCircuitBuilderVisionFeedback({
    originalGoal: "Build an indicator circuit.",
    review: {
      verdict: "bad",
      summary: "The drawing is difficult to follow.",
      findings: [
        {
          severity: "minor",
          category: "Spacing",
          observation: "A label is close to a symbol.",
          recommendation: "Improve label separation.",
        },
        {
          severity: "critical",
          category: "Connections",
          observation: "A wire endpoint is visually ambiguous.",
          recommendation: "Make the connection easier to identify.",
        },
      ],
      uncertainties: [],
    },
  });

  assert.ok(context.indexOf("[CRITICAL]") < context.indexOf("[MINOR]"));
  assert.match(context, /Original user goal: Build an indicator circuit\./);
  assert.match(context, /advisory/i);
  assert.match(context, /CircuitDraw validation/i);
  assert.match(context, /does not establish electrical correctness or safety/i);
});
