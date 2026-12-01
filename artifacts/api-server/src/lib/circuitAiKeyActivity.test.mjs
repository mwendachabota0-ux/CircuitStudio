import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getRecentCircuitAiKeyActivity,
  recordCircuitAiKeyAttempt,
  recordCircuitAiKeyFailure,
  recordCircuitAiKeyUsed,
  runWithCircuitAiKeyUsage,
} from "./circuitAiKeyActivity.ts";

test("records provider attempts, fallbacks, and successful keys per user", async () => {
  const userId = `key-activity-test-${crypto.randomUUID()}`;

  await runWithCircuitAiKeyUsage(userId, async () => {
    recordCircuitAiKeyAttempt(3);
    await Promise.resolve();
    recordCircuitAiKeyFailure(3);
    recordCircuitAiKeyAttempt(4);
    recordCircuitAiKeyUsed(4);
  });

  const [activity] = getRecentCircuitAiKeyActivity(userId);
  assert.ok(activity);
  assert.equal(activity.status, "running");
  assert.equal(activity.currentKeyNumber, null);
  assert.deepEqual(activity.attemptedKeyNumbers, [3, 4]);
  assert.deepEqual(activity.failedKeyNumbers, [3]);
  assert.deepEqual(activity.usedKeyNumbers, [4]);
});

test("does not expose another account's key activity", async () => {
  const firstUserId = `key-activity-test-${crypto.randomUUID()}`;
  const secondUserId = `key-activity-test-${crypto.randomUUID()}`;

  await runWithCircuitAiKeyUsage(firstUserId, () => {
    recordCircuitAiKeyAttempt(7);
  });

  assert.equal(getRecentCircuitAiKeyActivity(secondUserId).length, 0);
});
