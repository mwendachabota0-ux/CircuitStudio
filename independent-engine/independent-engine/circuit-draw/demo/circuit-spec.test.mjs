import assert from "node:assert/strict";
import test from "node:test";
import {
  findCircuitSpecInReply,
  parseCircuitSpecBlock,
} from "./circuit-spec.ts";

test("extracts a JSON CircuitSpec from a Gemini reply", () => {
  const spec = { title: "LED circuit", elements: [{ type: "battery" }] };
  const reply = `Here is the circuit:\n\n\`\`\`json\n${JSON.stringify(spec)}\n\`\`\``;

  assert.deepEqual(findCircuitSpecInReply(reply), spec);
});

test("accepts an unlabeled JSON code block with an elements array", () => {
  const spec = { elements: [] };

  assert.deepEqual(
    findCircuitSpecInReply(`\`\`\`\n${JSON.stringify(spec)}\n\`\`\``),
    spec,
  );
});

test("ignores unrelated or non-JSON code blocks", () => {
  assert.equal(
    findCircuitSpecInReply("```ts\nconst elements = [];\n```"),
    null,
  );
  assert.equal(findCircuitSpecInReply("No circuit spec was returned."), null);
});

test("rejects malformed JSON and objects without elements", () => {
  assert.equal(parseCircuitSpecBlock('{"elements":', "json"), null);
  assert.equal(parseCircuitSpecBlock('{"title":"not a circuit"}', "json"), null);
});
