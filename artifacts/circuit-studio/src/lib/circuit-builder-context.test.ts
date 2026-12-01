import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildInitialBuilderConversationSummary,
  MAX_BUILDER_CONVERSATION_SUMMARY_LENGTH,
  normalizeBuilderConversationSummary,
  RECENT_BUILDER_CONTEXT_MESSAGE_COUNT,
} from './circuit-builder-context.ts';

test('summarizes older turns while leaving recent turns in the conversation history', () => {
  const history = Array.from({ length: 12 }, (_, index) => ({
    role: index % 2 === 0 ? 'user' as const : 'assistant' as const,
    content: `circuit message ${index}`,
  }));
  const summary = buildInitialBuilderConversationSummary(history);

  assert.match(summary, /User: circuit message 0/);
  assert.doesNotMatch(summary, /circuit message 11/);
  assert.equal(history.slice(-RECENT_BUILDER_CONTEXT_MESSAGE_COUNT).length, 8);
});

test('omits old code blocks from the reconstructed summary', () => {
  const history = [
    { role: 'user' as const, content: 'Use this circuit: ```json\n{"elements": []}\n```' },
    ...Array.from({ length: RECENT_BUILDER_CONTEXT_MESSAGE_COUNT }, (_, index) => ({
      role: index % 2 === 0 ? 'assistant' as const : 'user' as const,
      content: `recent circuit detail ${index}`,
    })),
  ];

  assert.match(buildInitialBuilderConversationSummary(history), /\[older code omitted\]/);
  assert.doesNotMatch(buildInitialBuilderConversationSummary(history), /"elements"/);
});

test('bounds carry-over summaries when sessions are loaded', () => {
  assert.equal(normalizeBuilderConversationSummary(` ${'x'.repeat(2300)} `).length, MAX_BUILDER_CONVERSATION_SUMMARY_LENGTH);
  assert.equal(normalizeBuilderConversationSummary(null), '');
});

test('does not resurrect older circuit context after an unrelated topic change', () => {
  const history = [
    { role: 'user' as const, content: 'Build a two-loop resistor circuit.' },
    { role: 'assistant' as const, content: 'I can help with that circuit.' },
    { role: 'user' as const, content: 'Tell me about cold brew coffee.' },
    { role: 'assistant' as const, content: 'Cold brew steeps coffee in cool water.' },
    ...Array.from({ length: RECENT_BUILDER_CONTEXT_MESSAGE_COUNT }, (_, index) => ({
      role: index % 2 === 0 ? 'user' as const : 'assistant' as const,
      content: `this coffee detail ${index}`,
    })),
  ];

  const summary = buildInitialBuilderConversationSummary(history);
  assert.match(summary, /coffee/);
  assert.doesNotMatch(summary, /resistor/);
});
