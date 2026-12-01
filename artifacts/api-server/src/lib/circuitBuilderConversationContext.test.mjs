import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatBuilderConversationSummary,
  normalizeBuilderConversationSummary,
  MAX_BUILDER_CONVERSATION_SUMMARY_LENGTH,
  shouldDropBuilderConversationSummary,
} from "./circuitBuilderConversationContext.ts";
import { normalizeCircuitBuilderResponse } from "./circuitBuilderResponse.ts";

const brief = {
  goal: "",
  requirements: [],
  assumptions: [],
  openQuestions: [],
};

test("keeps a compact summary bounded and formats it as hidden background context", () => {
  const summary = `  ${"circuit decisions ".repeat(200)}  `;
  const normalized = normalizeBuilderConversationSummary(summary);

  assert.equal(normalized.length, MAX_BUILDER_CONVERSATION_SUMMARY_LENGTH);
  assert.match(formatBuilderConversationSummary(normalized), /private conversation context/i);
  assert.ok(
    formatBuilderConversationSummary('Use "Build mode" next.')
      .includes(JSON.stringify('Use "Build mode" next.')),
  );
});

test("keeps old context for circuit references and short follow-ups", () => {
  assert.equal(shouldDropBuilderConversationSummary("What value did we choose for the resistor?"), false);
  assert.equal(shouldDropBuilderConversationSummary("Make it smaller"), false);
  assert.equal(shouldDropBuilderConversationSummary("Thanks"), false);
});

test("drops old context when the user changes to an unrelated topic", () => {
  assert.equal(shouldDropBuilderConversationSummary("Tell me about cold brew coffee."), true);
  assert.equal(shouldDropBuilderConversationSummary("New topic: help me write a birthday card."), true);
});

test("preserves prior context if the model omits its summary", () => {
  const result = normalizeCircuitBuilderResponse(
    { answer: "Got it.", brief },
    brief,
    "The user is drafting a low-voltage LED indicator.",
  );

  assert.equal(
    result.conversationSummary,
    "The user is drafting a low-voltage LED indicator.",
  );
});
