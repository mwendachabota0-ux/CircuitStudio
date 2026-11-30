import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createCircuitBuilderProposalReviewLearningToken,
  createCircuitBuilderVisionReviewFingerprint,
  verifyCircuitBuilderProposalReviewLearningToken,
} from "./circuitBuilderProposalReviewLearning.ts";

const secret = "test-session-secret-with-at-least-thirty-two-characters";
const insight = {
  kind: "lesson",
  content: "Keep power and signal paths visually distinct.",
};

test("review-learning tokens are signed for one account and omit circuit data", () => {
  const token = createCircuitBuilderProposalReviewLearningToken({
    secret,
    userId: "user-one",
    privateNote: "AI proposal review: Readability needs improvement.",
    sharedInsights: [insight],
    eventId: "57b963b6-5486-4bc1-89d7-13d12c7a0fa2",
    now: 1_000,
  });

  assert.ok(token);
  const payload = verifyCircuitBuilderProposalReviewLearningToken(
    token,
    secret,
    "user-one",
    1_001,
  );
  assert.ok(payload);
  assert.equal(typeof payload.subject, "string");
  assert.deepEqual({
    eventId: "57b963b6-5486-4bc1-89d7-13d12c7a0fa2",
    expiresAt: 1_801_000,
    privateNote: "AI proposal review: Readability needs improvement.",
    sharedInsights: [insight],
  }, {
    eventId: payload.eventId,
    expiresAt: payload.expiresAt,
    privateNote: payload.privateNote,
    sharedInsights: payload.sharedInsights,
  });
  assert.equal("userId" in payload, false);
  assert.doesNotMatch(token, /user-one|circuit spec|original request/i);
});

test("review-learning tokens reject account changes, edits, expiry, and weak secrets", () => {
  const token = createCircuitBuilderProposalReviewLearningToken({
    secret,
    userId: "user-one",
    privateNote: null,
    sharedInsights: [insight],
    eventId: "57b963b6-5486-4bc1-89d7-13d12c7a0fa2",
    now: 1_000,
  });
  assert.ok(token);
  assert.equal(
    verifyCircuitBuilderProposalReviewLearningToken(token, secret, "user-two", 1_001),
    null,
  );
  assert.equal(
    verifyCircuitBuilderProposalReviewLearningToken(token, secret, "user-one", 1_801_000),
    null,
  );
  assert.equal(
    verifyCircuitBuilderProposalReviewLearningToken(`${token}x`, secret, "user-one", 1_001),
    null,
  );
  assert.equal(
    createCircuitBuilderProposalReviewLearningToken({
      secret: "short-secret",
      userId: "user-one",
      privateNote: null,
      sharedInsights: [],
    }),
    null,
  );
});

test("visual-review consent tokens bind the exact review without storing lesson content", () => {
  const reviewInput = {
    originalGoal: "Create an LED indicator.",
    spec: { title: "Indicator", elements: [{ type: "resistor", value: "1k" }] },
    review: { verdict: "good", summary: "Clear, readable layout." },
  };
  const fingerprint = createCircuitBuilderVisionReviewFingerprint(reviewInput);
  const reorderedFingerprint = createCircuitBuilderVisionReviewFingerprint({
    review: { summary: "Clear, readable layout.", verdict: "good" },
    spec: { elements: [{ value: "1k", type: "resistor" }], title: "Indicator" },
    originalGoal: "Create an LED indicator.",
  });
  assert.equal(fingerprint, reorderedFingerprint);
  assert.notEqual(
    fingerprint,
    createCircuitBuilderVisionReviewFingerprint({
      ...reviewInput,
      originalGoal: "Create another circuit.",
    }),
  );

  const token = createCircuitBuilderProposalReviewLearningToken({
    secret,
    userId: "user-one",
    privateNote: null,
    sharedInsights: [],
    eventId: "57b963b6-5486-4bc1-89d7-13d12c7a0fa2",
    visionReviewFingerprint: fingerprint,
    expiresInMs: 7 * 24 * 60 * 60 * 1000,
    now: 1_000,
  });
  assert.ok(token);
  const payload = verifyCircuitBuilderProposalReviewLearningToken(
    token,
    secret,
    "user-one",
    1_001,
  );
  assert.equal(payload?.visionReviewFingerprint, fingerprint);
  assert.doesNotMatch(token, /Create an LED|1k|Clear, readable/);
});
