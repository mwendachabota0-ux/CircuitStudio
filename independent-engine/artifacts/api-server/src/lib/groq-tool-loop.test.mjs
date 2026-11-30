import assert from "node:assert/strict";
import { test } from "node:test";
import { runGroqToolLoop } from "./groq-tool-loop.ts";

test("executes requested tools in order and returns their results to Groq", async () => {
  const executed = [];
  const requests = [];
  const result = await runGroqToolLoop({
    messages: [
      { role: "system", content: "Use the local circuit tools." },
      { role: "user", content: "Create a circuit spec." },
    ],
    tools: [{ type: "function", function: { name: "reference" } }],
    executeTool(name, args) {
      executed.push([name, args]);
      return { ok: true, name };
    },
    async complete(messages, options) {
      requests.push({ messages: [...messages], options });
      if (requests.length === 1) {
        return {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "call-reference",
              type: "function",
              function: {
                name: "get_circuit_component_reference",
                arguments: "{\"types\":[\"battery\"]}",
              },
            },
          ],
        };
      }

      assert.equal(messages.at(-1)?.role, "tool");
      assert.equal(messages.at(-1)?.tool_call_id, "call-reference");
      assert.match(messages.at(-1)?.content ?? "", /"ok":true/);
      assert.equal(options.toolChoice, "auto");
      return { role: "assistant", content: "The engine reference is checked." };
    },
  });

  assert.deepEqual(executed, [
    ["get_circuit_component_reference", { types: ["battery"] }],
  ]);
  assert.equal(result.content, "The engine reference is checked.");
  assert.equal(result.toolResults.length, 1);
  assert.equal(result.rounds, 2);
});

test("returns malformed tool arguments as a tool error for model correction", async () => {
  let secondRequestMessages = [];
  const result = await runGroqToolLoop({
    messages: [{ role: "user", content: "Check this circuit." }],
    tools: [],
    executeTool() {
      assert.fail("Malformed JSON must not reach a local tool.");
    },
    async complete(messages) {
      if (messages.some((message) => message.role === "tool")) {
        secondRequestMessages = messages;
        return { role: "assistant", content: "I corrected the tool arguments." };
      }
      return {
        role: "assistant",
        content: null,
        tool_calls: [
          {
            id: "call-bad",
            type: "function",
            function: { name: "validate_circuit_spec", arguments: "{" },
          },
        ],
      };
    },
  });

  assert.equal(result.content, "I corrected the tool arguments.");
  assert.match(secondRequestMessages.at(-1)?.content ?? "", /valid JSON/);
});

test("stops after the configured circuit-tool round limit", async () => {
  await assert.rejects(
    runGroqToolLoop({
      messages: [{ role: "user", content: "Create a circuit." }],
      tools: [],
      maxRounds: 1,
      executeTool: () => ({ ok: true }),
      async complete() {
        return {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "call-one",
              type: "function",
              function: { name: "check", arguments: "{}" },
            },
          ],
        };
      },
    }),
    /1-round circuit-tool limit/,
  );
});

test("repairs provider-side tool-call validation before returning an error", async () => {
  let attempts = 0;
  const repairMessages = [];
  const result = await runGroqToolLoop({
    messages: [{ role: "user", content: "Create a battery and resistor circuit." }],
    tools: [{ type: "function", function: { name: "materialize_circuit_topology" } }],
    executeTool(name, args) {
      return { ok: true, name, args };
    },
    async complete(messages) {
      attempts += 1;
      repairMessages.push(messages.at(-1)?.content ?? "");
      if (attempts === 1) {
        throw new Error(
          "Tool call validation failed: parameters for tool materialize_circuit_topology did not match schema: missing properties: topology",
        );
      }
      return {
        role: "assistant",
        content: "I included the topology field.",
      };
    },
  });

  assert.equal(attempts, 2);
  assert.match(repairMessages.at(-1) ?? "", /include both spec and topology/);
  assert.equal(result.content, "I included the topology field.");
});
