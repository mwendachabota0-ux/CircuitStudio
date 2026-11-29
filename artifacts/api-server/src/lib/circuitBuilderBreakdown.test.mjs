import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCircuitBuildStepPrompt,
  parseCircuitBuildBreakdown,
  shouldBreakDownCircuitRequest,
  splitCircuitBuildDescription,
} from "./circuitBuilderBreakdown.ts";

const plan = {
  summary: "Build a two-stage low-voltage controller.",
  requirements: [
    { id: "R1", text: "Use a 9 V battery." },
    { id: "R2", text: "Keep the relay coil separate from its contacts." },
  ],
  steps: [
    {
      title: "Create the supply and control section",
      task: "Build the supply and transistor control stage.",
      requirementIds: ["R1"],
    },
    {
      title: "Add the relay and verify the full circuit",
      task: "Add the relay section and check all stated connections.",
      requirementIds: ["R1", "R2"],
    },
  ],
};

test("long-request detection ignores a large current CircuitSpec", () => {
  const description = [
    "Circuit build description:\nAdd a label to the current design.",
    `Current CircuitSpec to edit:\n${JSON.stringify({
      title: "Existing",
      elements: Array.from({ length: 100 }, (_, index) => ({
        id: `R${index + 1}`,
        type: "resistor",
      })),
    })}`,
  ].join("\n\n");

  assert.equal(shouldBreakDownCircuitRequest(description), false);
  assert.ok(splitCircuitBuildDescription(description).currentSpecText);
});

test("long-request detection measures the user brief and saved brief", () => {
  const description =
    `Circuit build description:\n${"Describe each feature carefully. ".repeat(150)}\n\n` +
    `Current CircuitSpec to edit:\n${JSON.stringify({ title: "Existing", elements: [] })}`;

  assert.equal(shouldBreakDownCircuitRequest(description), true);
  assert.ok(
    splitCircuitBuildDescription(description).planningText.length > 4_000,
  );
});

test("a valid plan assigns every explicit requirement to ordered steps", () => {
  assert.deepEqual(parseCircuitBuildBreakdown(plan), plan);
});

test("a plan is rejected when it drops a requirement or refers to an unknown one", () => {
  assert.throws(
    () => parseCircuitBuildBreakdown({
      ...plan,
      steps: plan.steps.map((step) => ({ ...step, requirementIds: ["R1"] })),
    }),
    /unassigned/,
  );
  assert.throws(
    () => parseCircuitBuildBreakdown({
      ...plan,
      steps: [{ ...plan.steps[0], requirementIds: ["R99"] }, plan.steps[1]],
    }),
    /unknown requirement/,
  );
});

test("each Gemini phase prompt carries all requirements and the previous full spec", () => {
  const previousSpec = '{"title":"Working draft","elements":[]}';
  const prompt = buildCircuitBuildStepPrompt(plan, 1, previousSpec);

  assert.match(prompt, /R1: Use a 9 V battery/);
  assert.match(prompt, /R2: Keep the relay coil separate/);
  assert.match(prompt, /Current complete CircuitSpec to extend/);
  assert.match(prompt, /Working draft/);
  assert.match(prompt, /final phase/i);
});
