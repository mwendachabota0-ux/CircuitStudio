import assert from "node:assert/strict";
import { test } from "node:test";
import {
  enforceBuildPermission,
} from "./circuitBuilderPermission.ts";

const brief = { goal: "Switch a motor", requirements: [], assumptions: [], openQuestions: [] };
const proposal = { summary: "Motor driver", spec: { title: "Motor driver", elements: [] } };

test("holds a Chat proposal and keeps its reply focused on the circuit", () => {
  const result = enforceBuildPermission({
    nextMode: "build",
    answer: "I can create a schematic for a 24V motor switch. Click Build mode above when you're ready.",
    brief,
    proposal,
  }, "chat", [], "I need a 24V motor switch.");

  assert.equal(result.nextMode, "chat");
  assert.equal(result.proposal, undefined);
  assert.equal(result.answer, "I can create a schematic for a 24V motor switch.");
  assert.equal(result.buildApprovalRequested, true);
  assert.deepEqual(result.suggestedActions, []);
});

test("strips a proposal even when the model labels its response as Chat", () => {
  const result = enforceBuildPermission({
    nextMode: "chat",
    answer: "Here is a draft.",
    brief,
    proposal,
  }, "chat", [], "Please draw a motor controller.");

  assert.equal(result.nextMode, "chat");
  assert.equal(result.proposal, undefined);
  assert.equal(result.answer, "I can create a schematic for Motor driver.");
  assert.equal(result.buildApprovalRequested, true);
  assert.deepEqual(result.suggestedActions, []);
});

test("keeps clarification in Chat without asking for build approval early", () => {
  const answer = "What is the motor's current draw?";
  const result = enforceBuildPermission({
    nextMode: "build",
    answer,
    brief,
  }, "chat", [], "I need a 24V motor switch.");

  assert.equal(result.nextMode, "chat");
  assert.equal(result.answer, answer);
  assert.equal(result.buildApprovalRequested, undefined);
});

test("allows proposals only for a Build-mode request", () => {
  const response = { nextMode: "build", answer: "Here is the draft.", brief, proposal };
  assert.equal(enforceBuildPermission(response, "build", [], "Build it."), response);
});

test("an affirmative reply in Chat still waits for a manual Build selection", () => {
  const result = enforceBuildPermission({
    nextMode: "build",
    answer: "Here is the draft.",
    brief,
    proposal,
  }, "chat", [{ role: "assistant", content: "I can create a schematic for a 24V motor controller." }], "Yes, go ahead.");

  assert.equal(result.nextMode, "chat");
  assert.equal(result.proposal, undefined);
  assert.equal(result.answer, "I can create a schematic for Motor driver.");
  assert.equal(result.buildApprovalRequested, true);
});

test("a declined build summary does not ask again or expose a proposal", () => {
  const result = enforceBuildPermission({
    nextMode: "build",
    answer: "Here is the draft.",
    brief,
    proposal,
  }, "chat", [{ role: "assistant", content: "I can create a schematic for a 24V motor controller." }], "Not yet, keep discussing.");

  assert.equal(result.nextMode, "chat");
  assert.equal(result.proposal, undefined);
  assert.equal(result.buildApprovalRequested, undefined);
  assert.equal(result.answer, "Understood.");
});

test("removes a model-written Build instruction and tags the saved request", () => {
  const result = enforceBuildPermission({
    nextMode: "chat",
    answer: "I can create a schematic for a two-loop KVL network. Click Build mode above when you're ready, and I'll start.",
    brief,
  }, "chat", [], "I want a motor controller.");

  assert.equal(result.nextMode, "chat");
  assert.equal(result.answer, "I can create a schematic for a two-loop KVL network.");
  assert.equal(result.buildApprovalRequested, true);
  assert.deepEqual(result.suggestedActions, []);
});
