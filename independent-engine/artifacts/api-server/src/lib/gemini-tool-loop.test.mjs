import assert from "node:assert/strict";
import test from "node:test";
import {
  GeminiCircuitToolLimitError,
  runGeminiToolLoop,
  toGeminiFunctionDeclarations,
} from "./gemini-tool-loop.ts";

test("converts CircuitDraw schemas to Gemini schema type names", () => {
  const declarations = toGeminiFunctionDeclarations([
    {
      type: "function",
      function: {
        name: "check",
        description: "Check a circuit.",
        parameters: {
          type: "object",
          additionalProperties: false,
          properties: {
            spec: {
              type: "object",
              additionalProperties: false,
              properties: {
                elements: {
                  type: "array",
                  minItems: 1,
                  maxItems: 80,
                  items: { type: "string" },
                },
              },
            },
          },
          required: ["spec"],
        },
      },
    },
  ]);

  assert.equal(declarations[0].parameters.type, "OBJECT");
  assert.equal("additionalProperties" in declarations[0].parameters, false);
  assert.equal(
    declarations[0].parameters.properties.spec.properties.elements.type,
    "ARRAY",
  );
  assert.equal(
    "additionalProperties" in declarations[0].parameters.properties.spec,
    false,
  );
  assert.equal(
    declarations[0].parameters.properties.spec.properties.elements.items.type,
    "STRING",
  );
  assert.equal(
    "maxItems" in declarations[0].parameters.properties.spec.properties.elements,
    false,
  );
});

test("removes high-state schema constraints from Gemini declarations", () => {
  const declarations = toGeminiFunctionDeclarations([
    {
      type: "function",
      function: {
        name: "check",
        description: "Check a circuit.",
        parameters: {
          type: "object",
          properties: {
            types: {
              type: "array",
              minItems: 1,
              maxItems: 16,
              items: {
                type: "string",
                enum: ["resistor", "capacitor", "dcsource"],
                minLength: 1,
                maxLength: 160,
              },
            },
          },
        },
      },
    },
  ]);
  const types = declarations[0].parameters.properties.types;
  const items = types.items;

  assert.equal("minItems" in types, false);
  assert.equal("maxItems" in types, false);
  assert.equal("enum" in items, false);
  assert.equal("minLength" in items, false);
  assert.equal("maxLength" in items, false);
});

test("executes Gemini function calls and returns results for the next turn", async () => {
  const executed = [];
  let requests = 0;
  const result = await runGeminiToolLoop({
    contents: [{ role: "user", parts: [{ text: "Build this circuit." }] }],
    tools: [{ name: "reference", description: "Read a reference.", parameters: {} }],
    executeTool(name, args) {
      executed.push([name, args]);
      return { ok: true, name };
    },
    async complete(contents, options) {
      requests += 1;
      assert.equal(
        options.functionCallingMode,
        requests === 1 ? "ANY" : "AUTO",
      );
      if (requests === 1) {
        return {
          parts: [
            {
              functionCall: {
                name: "get_circuit_component_reference",
                args: { types: ["battery"] },
              },
            },
          ],
        };
      }

      assert.equal(contents.at(-1)?.role, "user");
      assert.deepEqual(contents.at(-1)?.parts[0]?.functionResponse, {
        name: "get_circuit_component_reference",
        response: { ok: true, name: "get_circuit_component_reference" },
      });
      return { parts: [{ text: "CircuitDraw reference checked." }] };
    },
  });

  assert.deepEqual(executed, [
    ["get_circuit_component_reference", { types: ["battery"] }],
  ]);
  assert.equal(result.content, "CircuitDraw reference checked.");
  assert.equal(result.toolResults.length, 1);
  assert.equal(result.rounds, 2);
});

test("continues past ten rounds for complex circuit requests", async () => {
  let requests = 0;
  const result = await runGeminiToolLoop({
    contents: [{ role: "user", parts: [{ text: "Build a complex circuit." }] }],
    tools: [],
    executeTool: () => ({ ok: true }),
    async complete() {
      requests += 1;
      if (requests <= 12) {
        return {
          parts: [
            { functionCall: { name: "check_circuit", args: { step: requests } } },
          ],
        };
      }
      return { parts: [{ text: "Circuit specification complete." }] };
    },
  });

  assert.equal(result.rounds, 13);
  assert.equal(result.toolResults.length, 12);
  assert.equal(result.content, "Circuit specification complete.");
});

test("stops when Gemini exceeds its configured tool-call limit", async () => {
  await assert.rejects(
    runGeminiToolLoop({
      contents: [{ role: "user", parts: [{ text: "Build a circuit." }] }],
      tools: [],
      maxToolCalls: 1,
      executeTool: () => ({ ok: true }),
      async complete() {
        return {
          parts: [
            { functionCall: { name: "first", args: {} } },
            { functionCall: { name: "second", args: {} } },
          ],
        };
      },
    }),
    /1-call circuit-tool limit/,
  );
});

test("reports a typed error when Gemini exceeds the configured round limit", async () => {
  await assert.rejects(
    runGeminiToolLoop({
      contents: [{ role: "user", parts: [{ text: "Build a circuit." }] }],
      tools: [],
      maxRounds: 1,
      executeTool: () => ({ ok: true }),
      async complete() {
        return {
          parts: [{ functionCall: { name: "check_circuit", args: {} } }],
        };
      },
    }),
    (error) =>
      error instanceof GeminiCircuitToolLimitError &&
      error.limitKind === "rounds" &&
      error.limit === 1,
  );
});

test("retries one empty Gemini candidate with a corrective turn", async () => {
  let requests = 0;
  const result = await runGeminiToolLoop({
    contents: [{ role: "user", parts: [{ text: "Build a circuit." }] }],
    tools: [],
    executeTool: () => ({ ok: true }),
    async complete(contents) {
      requests += 1;
      if (requests === 1) {
        return { parts: [{}] };
      }

      assert.match(contents.at(-1)?.parts[0]?.text ?? "", /contained no text/);
      return { parts: [{ text: "Here is the completed circuit." }] };
    },
  });

  assert.equal(result.content, "Here is the completed circuit.");
  assert.equal(result.rounds, 2);
});
