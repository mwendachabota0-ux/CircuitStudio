import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  normalizeCircuitBuildRequest,
  shouldClearSubmittedDraft,
} from './circuit-builder-request-utils.ts';

test('builder requests retain only concise recent history', () => {
  const request = {
    message: 'Continue the design.',
    mode: 'chat' as const,
    history: Array.from({ length: 10 }, (_, index) => ({
      role: (index % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `message-${index}-${'x'.repeat(3_500)}`,
    })),
  };

  const normalized = normalizeCircuitBuildRequest(request);

  assert.equal(normalized.history?.length, 8);
  assert.match(normalized.history?.[0]?.content ?? '', /message-2-/);
  assert.ok((normalized.history?.[0]?.content.length ?? Infinity) <= 3_000);
  assert.match(normalized.history?.[0]?.content ?? '', /Earlier context shortened/);
});

test('request normalization preserves absent history', () => {
  const request = { message: 'Hello.', mode: 'chat' as const };
  assert.equal(normalizeCircuitBuildRequest(request), request);
});

test('submitted composer drafts clear only when the user has not edited them', () => {
  assert.equal(shouldClearSubmittedDraft(3, 3, 'Build an LED indicator.', 'Build an LED indicator.'), true);
  assert.equal(shouldClearSubmittedDraft(3, 4, 'Add a buzzer too.', 'Build an LED indicator.'), false);
  assert.equal(shouldClearSubmittedDraft(3, 4, '', 'Build an LED indicator.'), false);
});
