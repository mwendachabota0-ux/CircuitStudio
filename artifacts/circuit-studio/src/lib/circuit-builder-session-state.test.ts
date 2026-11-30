import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clearAppliedBuilderProposal,
  createEmptyBuilderSessionState,
  discardStagedBuilderProposal,
  getBuilderHistoryStorageKey,
  getNextBuilderHistoryTimestamp,
  normalizeBuilderSessionState,
  updateBuilderSessionState,
} from './circuit-builder-session-state.ts';

const spec = { title: 'Timer circuit', elements: [] };

const isCircuitSpec = (value: unknown): value is typeof spec =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as { title?: unknown }).title === 'string' &&
  Array.isArray((value as { elements?: unknown }).elements);

test('legacy recovery data migrates while staged proposal and user draft survive', () => {
  const saved = normalizeBuilderSessionState(
    {
      version: 1,
      status: 'running',
      proposal: { summary: 'Updated timer', spec },
      proposalValidation: { errors: [], warnings: ['Check the component rating.'] },
      rejectedProposalSpec: { title: 'Unapplied old proposal', elements: [] },
      retryFeedback: { message: 'Old recovery state', canRetryManually: true },
      repairDiagnostics: [{ attempt: 3, outcome: 'exhausted' }],
      retryAttempt: 3,
      retryKind: 'repair',
      lastRequest: { message: 'Old request' },
      externalFixDraft: '{"title":"Old correction"}',
      composerDraft: 'Keep the existing components.',
    },
    isCircuitSpec,
  );

  assert.deepEqual(saved, {
    version: 1,
    proposal: { summary: 'Updated timer', spec },
    proposalValidation: { errors: [], warnings: ['Check the component rating.'] },
    composerDraft: 'Keep the existing components.',
  });
  assert.equal('rejectedProposalSpec' in saved, false);
});

test('discarding or applying a staged proposal preserves only the user draft', () => {
  const staged = normalizeBuilderSessionState(
    {
      version: 1,
      proposal: { summary: 'Updated timer', spec },
      proposalValidation: { errors: [], warnings: [] },
      composerDraft: '',
    },
    isCircuitSpec,
  );

  const discarded = discardStagedBuilderProposal(staged);
  assert.deepEqual(discarded, { version: 1, composerDraft: '' });

  const applied = clearAppliedBuilderProposal({
    ...staged,
    composerDraft: 'Keep this follow-up.',
  });
  assert.deepEqual(applied, {
    version: 1,
    composerDraft: 'Keep this follow-up.',
  });

  const retainedDraft = updateBuilderSessionState(staged, {
    composerDraft: 'Keep this follow-up.',
  });
  assert.equal(retainedDraft.composerDraft, 'Keep this follow-up.');
});

test('sessions without saved state migrate to a clean builder session', () => {
  assert.deepEqual(normalizeBuilderSessionState(undefined, isCircuitSpec), {
    version: 1,
    composerDraft: '',
  });
  assert.deepEqual(createEmptyBuilderSessionState(), {
    version: 1,
    composerDraft: '',
  });
});

test('builder history remains separate per user with monotonic timestamps', () => {
  const aliceKey = getBuilderHistoryStorageKey('user_alice');
  const bobKey = getBuilderHistoryStorageKey('user_bob');
  assert.notEqual(aliceKey, bobKey);
  assert.match(aliceKey, /user_alice$/);
  assert.equal(getNextBuilderHistoryTimestamp(500, 400), 501);
  assert.equal(getNextBuilderHistoryTimestamp(500, 501), 501);
  assert.equal(getNextBuilderHistoryTimestamp(undefined, 500), 500);
});
