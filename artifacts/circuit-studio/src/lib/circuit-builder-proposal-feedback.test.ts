import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCircuitProposalCorrectionRequest } from './circuit-builder-proposal-feedback.ts';

test('drawing-check feedback sends findings, user notes, and the exact staged spec to Build', () => {
  const proposal = {
    title: 'Dual-Power Supply Diode OR-Gate Network',
    elements: [{ type: 'crossing', id: 'X1' }],
  };
  const history = [
    { role: 'user' as const, content: 'Build a dual-power supply OR network.' },
    { role: 'assistant' as const, content: 'I have a draft for review.' },
  ];
  const brief = {
    goal: 'Combine two supply rails.',
    requirements: ['Keep both supplies isolated with diodes.'],
    assumptions: [],
    openQuestions: [],
  };
  const request = buildCircuitProposalCorrectionRequest({
    proposal,
    originalRequest: 'Build a dual-power supply diode OR-gate network.',
    validationFindings: [
      'crossing "X1": crossing element is missing required properties: at.',
      'crossing "X2": crossing element is missing required properties: at.',
    ],
    additionalFeedback: 'Keep the two input rails visually separate.',
    history,
    brief,
  });

  assert.equal(request.mode, 'build');
  assert.equal(request.currentSpec, proposal);
  assert.equal(request.history, history);
  assert.equal(request.brief, brief);
  assert.match(request.message, /Original request: Build a dual-power supply diode OR-gate network/);
  assert.match(request.message, /crossing "X1".*missing required properties: at/);
  assert.match(request.message, /crossing "X2".*missing required properties: at/);
  assert.match(request.message, /Keep the two input rails visually separate/);
  assert.match(request.message, /complete corrected CircuitSpec/);
});

test('drawing-check correction requests stay within bounded feedback and findings', () => {
  const request = buildCircuitProposalCorrectionRequest({
    proposal: { title: 'Test circuit', elements: [] },
    originalRequest: 'x'.repeat(3000),
    validationFindings: Array.from({ length: 20 }, (_, index) => `${index}:${'y'.repeat(700)}`),
    additionalFeedback: 'z'.repeat(3000),
    history: [],
    brief: {
      goal: '',
      requirements: [],
      assumptions: [],
      openQuestions: [],
    },
  });

  assert.ok(request.message.length <= 10_000);
  assert.match(request.message, /11\./);
  assert.doesNotMatch(request.message, /13\./);
});
