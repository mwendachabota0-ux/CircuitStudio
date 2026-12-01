import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advanceCircuitBuildCheckpoint,
  getNextCircuitBuildStepIndex,
  getTopologyValidatedSpec,
  pauseCircuitBuildCheckpoint,
} from "./circuitBuilderStageCheckpoint.ts";

const plan = {
  summary: "Build and validate a staged circuit.",
  requirements: [{ id: "R1", text: "Preserve the specified circuit behavior." }],
  steps: [
    { title: "Build the supply", task: "Create the validated supply.", requirementIds: ["R1"] },
    { title: "Complete the circuit", task: "Finish and validate the complete topology.", requirementIds: ["R1"] },
  ],
};

const firstPhaseSpec = {
  title: "Supply draft",
  elements: [{ id: "B1", type: "battery" }],
};

function checkpoint(overrides = {}) {
  return {
    buildId: "build-1",
    kind: "build-chat",
    status: "running",
    requestFingerprint: "a".repeat(64),
    plan,
    nextStepIndex: 1,
    currentSpec: firstPhaseSpec,
    updatedAt: 100,
    ...overrides,
  };
}

test("pausing preserves the last validated spec and exact resume phase", () => {
  const paused = pauseCircuitBuildCheckpoint(
    checkpoint(),
    "Provider stopped during phase two.",
    200,
  );

  assert.equal(paused.status, "paused");
  assert.equal(paused.nextStepIndex, 1);
  assert.deepEqual(paused.currentSpec, firstPhaseSpec);
  assert.equal(paused.buildId, "build-1");
  assert.equal(paused.requestFingerprint, "a".repeat(64));
  assert.equal(paused.updatedAt, 200);
});

test("resuming advances only after a validated phase and clears the old error", () => {
  const paused = pauseCircuitBuildCheckpoint(
    checkpoint(),
    "Previous phase attempt stopped.",
    200,
  );
  const completedSpec = {
    title: "Complete circuit",
    elements: [{ id: "B1", type: "battery" }, { id: "R1", type: "resistor" }],
  };
  const resumed = advanceCircuitBuildCheckpoint(
    paused,
    getNextCircuitBuildStepIndex(paused),
    completedSpec,
    plan.steps.length,
    300,
  );

  assert.equal(resumed.status, "ready");
  assert.equal(resumed.nextStepIndex, 2);
  assert.deepEqual(resumed.currentSpec, completedSpec);
  assert.equal(resumed.updatedAt, 300);
  assert.equal("lastError" in resumed, false);
  assert.equal(getNextCircuitBuildStepIndex(resumed), 2);
});

test("a new build starts at phase zero", () => {
  assert.equal(getNextCircuitBuildStepIndex(undefined), 0);
});

test("only the latest successful structural and topology validation is accepted", () => {
  const validatedSpec = { title: "Validated", elements: [{ id: "B1" }] };
  const passing = {
    name: "validate_circuit_spec",
    arguments: { spec: validatedSpec },
    result: { ok: true, topologyChecked: true, topologyMatches: true },
  };

  assert.deepEqual(getTopologyValidatedSpec([passing]), validatedSpec);
  assert.equal(getTopologyValidatedSpec([
    passing,
    {
      ...passing,
      result: { ok: false, topologyChecked: true, topologyMatches: true },
    },
  ]), undefined);
  assert.equal(getTopologyValidatedSpec([
    { ...passing, result: { ok: true, topologyChecked: true, topologyMatches: false } },
  ]), undefined);
});
