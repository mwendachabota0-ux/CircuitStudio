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
      title: "Establish the 9 V supply",
      task: "Add the requested 9 V source to the draft.",
      requirementIds: ["R1"],
    },
    {
      title: "Add the control stage",
      task: "Create the transistor control stage using the existing supply.",
      requirementIds: ["R1"],
    },
    {
      title: "Add the isolated relay coil",
      task: "Add the relay coil and keep it separate from its contacts.",
      requirementIds: ["R2"],
    },
    {
      title: "Connect the relay contacts",
      task: "Add the contact connections without joining them to the coil.",
      requirementIds: ["R2"],
    },
    {
      title: "Validate the complete circuit",
      task: "Check the full circuit and all stated supply and relay requirements.",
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

test("the planner can choose the phase count to fit the request", () => {
  const onePhasePlan = {
    ...plan,
    steps: [{
      title: "Build and validate the requested circuit",
      task: "Complete the supply and relay requirements in one coherent draft.",
      requirementIds: ["R1", "R2"],
    }],
  };
  assert.equal(parseCircuitBuildBreakdown(onePhasePlan).steps.length, 1);

  const twelvePhasePlan = {
    ...plan,
    steps: Array.from({ length: 12 }, (_, index) => ({
      title: `Circuit phase ${index + 1}`,
      task: `Complete coherent circuit phase ${index + 1}.`,
      requirementIds: index === 11 ? ["R1", "R2"] : [index % 2 === 0 ? "R1" : "R2"],
    })),
  };
  assert.equal(parseCircuitBuildBreakdown(twelvePhasePlan).steps.length, 12);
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

test("Gemini phase prompts stay focused and the final phase checks all requirements", () => {
  const previousSpec = '{"title":"Working draft","elements":[]}';
  const focusedPrompt = buildCircuitBuildStepPrompt(plan, 0, previousSpec);
  const prompt = buildCircuitBuildStepPrompt(plan, 4, previousSpec);

  assert.match(focusedPrompt, /R1: Use a 9 V battery/);
  assert.doesNotMatch(focusedPrompt, /R2: Keep the relay coil separate/);
  assert.match(focusedPrompt, /Requirements for this phase/);
  assert.match(prompt, /R1: Use a 9 V battery/);
  assert.match(prompt, /R2: Keep the relay coil separate/);
  assert.match(prompt, /All user requirements to verify/);
  assert.match(prompt, /Current complete CircuitSpec to extend/);
  assert.match(prompt, /Working draft/);
  assert.match(prompt, /final phase/i);
});
