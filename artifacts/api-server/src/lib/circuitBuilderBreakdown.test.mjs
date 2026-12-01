import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCircuitBuildStepPrompt,
  assessCircuitBuildWorkload,
  createCircuitBuildBreakdown,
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

test("short requests with several connected subsystems use staged work", () => {
  const description = [
    "Use a 9 V battery supply.",
    "The sensor measures temperature.",
    "The controller enables an LED load.",
    "Protect the output from overcurrent.",
    "Keep the relay coil separate from its contacts.",
    "Activate the relay only after the sensor reading is stable.",
  ].join(" ");

  const assessment = assessCircuitBuildWorkload(description);

  assert.ok(description.length < 4_000);
  assert.equal(assessment.shouldStage, true);
  assert.ok(assessment.subsystemCount >= 4);
});

test("the planner can keep a long request in one meaningful phase without filler", async (context) => {
  const onePhasePlan = {
    summary: "Build and validate the requested low-voltage circuit.",
    requirements: [
      { id: "R1", text: "Use the requested supply." },
      { id: "R2", text: "Keep the relay coil separate from its contacts." },
    ],
    steps: [{
      title: "Build and validate the complete circuit",
      task: "Complete the supply and isolated relay behavior as one coherent design.",
      requirementIds: ["R1", "R2"],
    }],
  };
  const longRequest = "Build a low-voltage controller. ".repeat(150);
  let plannerPrompt = "";
  process.env.GROQ_API_KEY = "test-only-placeholder";
  context.mock.method(globalThis, "fetch", async (_url, init) => {
    const body = JSON.parse(init.body);
    plannerPrompt = body.messages[0].content;
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(onePhasePlan) } }],
    }), { status: 200 });
  });

  const result = await createCircuitBuildBreakdown(longRequest);

  assert.equal(result.plan.steps.length, 1);
  assert.match(plannerPrompt, /do not split trivial details or add filler phases/i);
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
