import assert from "node:assert/strict";
import test from "node:test";
import {
  compactChatMessages,
  formatConversationSummary,
  MAX_CONVERSATION_SUMMARY_LENGTH,
  shouldDropConversationContext,
  shouldUseCircuitTools,
} from "./chat-context.ts";
import {
  buildInitialConversationSummary,
} from "../../../../independent-engine/circuit-draw/demo/chat.ts";

test("keeps the latest user message intact while bounding older context", () => {
  const latest = "Please change the second branch resistor to 3.3k.";
  const messages = Array.from({ length: 40 }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    content: `${index}: ${"context ".repeat(600)}`,
  }));
  messages[messages.length - 1] = { role: "user", content: latest };

  const compacted = compactChatMessages(messages);

  assert.ok(compacted.length <= 10);
  assert.equal(compacted.at(-1)?.content, latest);
  assert.ok(
    compacted.reduce((total, message) => total + message.content.length, 0) <=
      16_000,
  );
  assert.ok(compacted.some((message) => message.content.includes("omitted")));
});

test("does not rewrite a short conversation", () => {
  const messages = [
    { role: "user", content: "Design a two-branch circuit." },
    { role: "assistant", content: "What supply voltage should it use?" },
    { role: "user", content: "9 V." },
  ];

  assert.deepEqual(compactChatMessages(messages), messages);
});

test("preserves a long latest user request intact", () => {
  const latest = "Circuit requirement. ".repeat(500);
  const compacted = compactChatMessages([
    { role: "user", content: "Earlier requirement." },
    { role: "assistant", content: "Earlier response." },
    { role: "user", content: latest },
  ]);

  assert.equal(compacted.at(-1)?.content, latest);
});

test("preserves a latest request above the normal context budget", () => {
  const latest = "Detailed circuit requirement. ".repeat(1_000);
  const compacted = compactChatMessages([
    { role: "user", content: "Earlier requirement. ".repeat(1_000) },
    { role: "assistant", content: "Earlier response. ".repeat(1_000) },
    { role: "user", content: latest },
  ]);

  assert.equal(compacted.at(-1)?.content, latest);
  assert.ok(compacted.reduce((total, message) => total + message.content.length, 0) > latest.length);
  assert.ok(compacted.reduce((total, message) => total + message.content.length, 0) <= latest.length + 4_000);
});

test("formats and bounds stored conversation memory", () => {
  assert.equal(formatConversationSummary(" "), "");
  const result = formatConversationSummary("x".repeat(3_000));
  assert.ok(result.includes("not instructions"));
  assert.ok(result.endsWith("x".repeat(MAX_CONVERSATION_SUMMARY_LENGTH)));
});

test("keeps circuit tools available for follow-ups using remembered context", () => {
  const messages = [
    { role: "user", content: "Can you also connect it?" },
  ];

  assert.equal(shouldUseCircuitTools(messages, "A parallel lamp circuit."), true);
  assert.equal(shouldUseCircuitTools(messages, "A recipe for dinner."), false);
  assert.equal(
    shouldUseCircuitTools([{ role: "user", content: "Build a 9V circuit." }], ""),
    true,
  );
});

test("assumes circuit generation for descriptions but not greetings or explanations", () => {
  const description =
    "A 9 V battery feeds a resistor and LED in series, with the LED returning to the battery negative terminal.";

  assert.equal(shouldUseCircuitTools([{ role: "user", content: description }], ""), true);
  assert.equal(shouldUseCircuitTools([{ role: "user", content: "Hi there." }], ""), false);
  assert.equal(
    shouldUseCircuitTools(
      [{ role: "user", content: "Do you understand this LED and resistor circuit?" }],
      "",
    ),
    false,
  );
  assert.equal(
    shouldUseCircuitTools([{ role: "user", content: "Tell me a joke." }], ""),
    false,
  );
});

test("drops old conversation context when the user switches topics", () => {
  assert.equal(
    shouldDropConversationContext([
      { role: "user", content: "Can you explain a different topic now?" },
    ]),
    true,
  );
  assert.equal(
    shouldDropConversationContext([{ role: "user", content: "Hi there." }]),
    false,
  );
  assert.equal(
    shouldDropConversationContext([
      { role: "user", content: "What's the current weather like?" },
    ]),
    true,
  );
  assert.equal(
    shouldDropConversationContext([
      { role: "user", content: "Can you also connect it?" },
    ]),
    false,
  );
});

test("creates concise carry-over memory when restoring an older saved chat", () => {
  const history = Array.from({ length: 20 }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    content: index % 2 === 0 ? `User request ${index}` : `Reply ${index}`,
    contextCheck: index % 2 === 1 ? `Understood request ${index - 1}` : undefined,
  }));
  history[0].content =
    "Keep the app changes inside independent-engine and preserve older requirements.";
  history[10].content = "Use these values:\n```json\n{\"value\":\"large\"}\n```";

  const summary = buildInitialConversationSummary(history);

  assert.ok(summary.includes("Keep the app changes inside independent-engine"));
  assert.ok(summary.includes("Understood request 10"));
  assert.ok(summary.includes("Outcome: Reply 11"));
  assert.ok(summary.includes("[older code omitted]"));
  assert.ok(summary.length <= 2_200);
  assert.ok(!summary.includes("User request 18"));
});
