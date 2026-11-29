import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_PROVIDER_MESSAGE_CHUNK_LENGTH,
  splitLatestUserMessage,
  splitMessageWithoutLoss,
} from "./message-chunker.ts";

test("splits long text into ordered chunks without changing any characters", () => {
  const content = [
    "### Circuit overview",
    "A 24 V supply feeds five resistors and two switches.",
    "The first branch has R2 and R3; the second has R4 and R5.",
    "Kirchhoff's laws explain the current and voltage behavior.",
  ]
    .join("\n\n")
    .repeat(120);

  const chunks = splitMessageWithoutLoss(content);

  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= MAX_PROVIDER_MESSAGE_CHUNK_LENGTH));
  assert.equal(chunks.join(""), content);
});

test("does not split a surrogate pair across chunks", () => {
  const content = `${"x".repeat(MAX_PROVIDER_MESSAGE_CHUNK_LENGTH - 1)}😀tail`;
  const chunks = splitMessageWithoutLoss(content);

  assert.equal(chunks.join(""), content);
  assert.ok(chunks.every((chunk) => !/[\uD800-\uDBFF]$/.test(chunk)));
  assert.ok(chunks.every((chunk) => !/^[\uDC00-\uDFFF]/.test(chunk)));
});

test("replaces only the latest user message with exact sequential parts", () => {
  const messages = [
    { role: "user", content: "Earlier question." },
    { role: "assistant", content: "Earlier answer." },
    { role: "user", content: "Details. ".repeat(1_600) },
  ];
  const chunks = splitLatestUserMessage(messages);
  const finalParts = chunks.slice(2);

  assert.ok(finalParts.length > 1);
  assert.ok(finalParts.every((message) => message.role === "user"));
  assert.equal(finalParts.map((message) => message.content).join(""), messages[2].content);
  assert.deepEqual(chunks.slice(0, 2), messages.slice(0, 2));
});
