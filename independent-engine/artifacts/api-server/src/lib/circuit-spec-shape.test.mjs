import assert from "node:assert/strict";
import { test } from "node:test";
import { getCircuitSpecShapeError } from "./circuit-spec-shape.ts";

test("accepts a CircuitSpec object with a non-empty elements array", () => {
  assert.equal(
    getCircuitSpecShapeError({ elements: [{ type: "resistor", id: "R1" }] }),
    undefined,
  );
});

test("explains the required wrapper for invalid CircuitSpec shapes", () => {
  for (const spec of [null, [], { elements: {} }, { nodes: [] }]) {
    assert.match(
      getCircuitSpecShapeError(spec),
      /object with an "elements" array/,
    );
    assert.match(getCircuitSpecShapeError(spec), /spec: \{ elements:/);
  }
});

test("requires at least one element", () => {
  assert.match(
    getCircuitSpecShapeError({ elements: [] }),
    /must contain at least one element/,
  );
});
