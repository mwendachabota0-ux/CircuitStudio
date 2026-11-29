import assert from "node:assert/strict";
import { test } from "node:test";
import { repairCircuitIssuesOneAtATime } from "./sequential-circuit-repair.ts";

test("fixes the first finding, revalidates, then advances to the next", async () => {
  const repairCalls = [];
  const validationCalls = [];
  const initialValue = {
    remaining: ["wire overlaps battery", "LED polarity is reversed"],
  };

  const result = await repairCircuitIssuesOneAtATime({
    initialValue,
    validate(value) {
      validationCalls.push([...value.remaining]);
      return { ok: value.remaining.length === 0, errors: [...value.remaining] };
    },
    repair(value, activeIssue, currentErrors, attempt) {
      repairCalls.push({ activeIssue, currentErrors, attempt });
      return {
        remaining: value.remaining.filter((issue) => issue !== activeIssue),
      };
    },
  });

  assert.deepEqual(
    repairCalls.map((call) => call.activeIssue),
    ["wire overlaps battery", "LED polarity is reversed"],
  );
  assert.deepEqual(
    validationCalls,
    [
      ["wire overlaps battery", "LED polarity is reversed"],
      ["LED polarity is reversed"],
      [],
    ],
  );
  assert.deepEqual(result.resolvedIssues, [
    "wire overlaps battery",
    "LED polarity is reversed",
  ]);
  assert.equal(result.report.ok, true);
  assert.equal(result.steps, 2);
});

test("retries the current issue before moving on", async () => {
  const repairCalls = [];
  let attemptCount = 0;

  const result = await repairCircuitIssuesOneAtATime({
    initialValue: { remaining: ["bad wire endpoint", "missing label"] },
    validate(value) {
      return { ok: value.remaining.length === 0, errors: [...value.remaining] };
    },
    repair(value, activeIssue, _currentErrors, attempt) {
      repairCalls.push({ activeIssue, attempt });
      attemptCount += 1;
      if (attemptCount === 1) {
        return { remaining: [...value.remaining] };
      }
      return {
        remaining: value.remaining.filter((issue) => issue !== activeIssue),
      };
    },
  });

  assert.deepEqual(repairCalls, [
    { activeIssue: "bad wire endpoint", attempt: 1 },
    { activeIssue: "bad wire endpoint", attempt: 2 },
    { activeIssue: "missing label", attempt: 1 },
  ]);
  assert.equal(result.report.ok, true);
});

test("keeps retrying a stubborn issue within the configured repair budget", async () => {
  const attempts = [];
  const result = await repairCircuitIssuesOneAtATime({
    initialValue: { remaining: ["unresolved wire"] },
    maxSteps: 24,
    maxAttemptsPerIssue: 5,
    validate(value) {
      return { ok: value.remaining.length === 0, errors: [...value.remaining] };
    },
    repair(value, activeIssue, _currentErrors, attempt) {
      attempts.push(attempt);
      return {
        remaining: attempt < 5
          ? [...value.remaining]
          : value.remaining.filter((issue) => issue !== activeIssue),
      };
    },
  });

  assert.deepEqual(attempts, [1, 2, 3, 4, 5]);
  assert.equal(result.report.ok, true);
  assert.equal(result.steps, 5);
});

test("stops safely when the model cannot submit a correction", async () => {
  let repairAttempts = 0;
  const result = await repairCircuitIssuesOneAtATime({
    initialValue: { remaining: ["unresolved wire"] },
    validate(value) {
      return { ok: value.remaining.length === 0, errors: [...value.remaining] };
    },
    repair() {
      repairAttempts += 1;
      return null;
    },
  });

  assert.equal(repairAttempts, 1);
  assert.deepEqual(result.report.errors, ["unresolved wire"]);
  assert.deepEqual(result.resolvedIssues, []);
});
