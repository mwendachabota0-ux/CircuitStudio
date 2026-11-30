import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CircuitVisionReview } from '@workspace/api-client-react';
import {
  buildVisionRevisionRequest,
  canApplyCircuitProposal,
  getInitialVisionLearningStatus,
  normalizeVisionLearningFields,
  prioritizeVisionFindings,
} from './circuit-builder-vision.ts';

const review: CircuitVisionReview = {
  verdict: 'bad',
  summary: 'The drawing is difficult to follow.',
  scores: {
    readability: 2,
    layout_and_spacing: 2,
    electrical_conventions: 3,
    connection_clarity: 2,
    overall_finish: 2,
  },
  strengths: [],
  findings: [
    {
      severity: 'minor',
      category: 'Spacing',
      observation: 'Two labels are close together.',
      recommendation: 'Improve label separation.',
    },
    {
      severity: 'critical',
      category: 'Connections',
      observation: 'A wire endpoint is visually ambiguous.',
      recommendation: 'Make the connection easier to identify.',
    },
    {
      severity: 'major',
      category: 'Readability',
      observation: 'The output path is hard to trace.',
      recommendation: 'Make the output path easier to follow.',
    },
  ],
  uncertainties: [],
};

test('only a Bad visual verdict blocks an otherwise valid proposal', () => {
  assert.equal(canApplyCircuitProposal(false, 'good'), false);
  assert.equal(canApplyCircuitProposal(true, 'bad'), false);
  assert.equal(canApplyCircuitProposal(true, 'good'), true);
  assert.equal(canApplyCircuitProposal(true, 'excellent'), true);
  assert.equal(canApplyCircuitProposal(true, 'uncertain'), true);
  assert.equal(canApplyCircuitProposal(true, undefined), true);
});

test('prioritizes critical and major visual findings ahead of minor notes', () => {
  assert.deepEqual(
    prioritizeVisionFindings(review.findings).map((finding) => finding.severity),
    ['critical', 'major', 'minor'],
  );
});

test('prepares a Gemini revision with the exact proposal and goal as context', () => {
  const proposal = { title: 'LED indicator', elements: [] };
  const goal = 'Build an LED indicator.';
  const request = buildVisionRevisionRequest({
    proposal,
    originalGoal: goal,
    review,
    history: [{ role: 'user', content: goal }],
    brief: {
      goal,
      requirements: ['Keep the current parts.'],
      assumptions: [],
      openQuestions: [],
    },
  });

  assert.equal(request.mode, 'build');
  assert.equal(request.currentSpec, proposal);
  assert.equal(request.visionFeedback?.originalGoal, goal);
  assert.match(request.message, /Original goal: Build an LED indicator\./);
  assert.match(request.message, /\[CRITICAL\] Connections/);
  assert.ok(
    request.message.indexOf('[CRITICAL]') <
      request.message.indexOf('[MINOR]'),
  );
  assert.match(request.message, /not electrical validation or safety certification/i);
  assert.deepEqual(
    request.visionFeedback?.review.findings.map((finding) => finding.severity),
    ['critical', 'major', 'minor'],
  );
  assert.match(request.message, /staged proposal/i);
  assert.match(request.message, /Do not apply/i);
});

test('Good and Excellent reviews wait for the user to apply before asking to save a lesson', () => {
  assert.equal(getInitialVisionLearningStatus('excellent'), 'awaiting-apply');
  assert.equal(getInitialVisionLearningStatus('good'), 'awaiting-apply');
  assert.equal(getInitialVisionLearningStatus('uncertain'), undefined);
});

test('clears legacy lesson failures that no longer have a valid save authorization', () => {
  const restored = normalizeVisionLearningFields({
    visionReviewId: '00000000-0000-4000-8000-000000000001',
    visionLearningToken: 'signed-review-token',
    visionLearningStatus: 'saving',
    visionLearningError: 'temporary network issue',
  }, 'excellent');

  assert.equal(restored.visionReviewId, '00000000-0000-4000-8000-000000000001');
  assert.equal(restored.visionLearningToken, undefined);
  assert.equal(restored.visionLearningAuthorization, undefined);
  assert.equal(restored.visionLearningStatus, 'awaiting-apply');
  assert.equal(restored.visionLearningError, undefined);
  assert.equal(
    normalizeVisionLearningFields({ visionLearningToken: 'token' }, 'excellent')
      .visionLearningStatus,
    'awaiting-apply',
  );
  assert.equal(
    normalizeVisionLearningFields({
      visionLearningToken: 'token',
      visionLearningStatus: 'saving',
    }, 'excellent').visionLearningStatus,
    'awaiting-apply',
  );
  assert.equal(
    normalizeVisionLearningFields({
      visionLearningStatus: 'error',
    }, 'good').visionLearningStatus,
    'awaiting-apply',
  );
  assert.equal(
    normalizeVisionLearningFields({
      visionLearningStatus: 'awaiting-consent',
    }, 'excellent').visionLearningStatus,
    'awaiting-apply',
  );
  assert.equal(
    normalizeVisionLearningFields({
      visionLearningAuthorization: 'signed-review-authorization',
      visionLearningStatus: 'saving',
    }, 'good').visionLearningAuthorization,
    'signed-review-authorization',
  );
  assert.equal(
    normalizeVisionLearningFields({
      visionLearningAuthorization: 'signed-review-authorization',
      visionLearningStatus: 'saving',
    }, 'excellent').visionLearningStatus,
    'awaiting-consent',
  );
});
