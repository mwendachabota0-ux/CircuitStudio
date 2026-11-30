import assert from "node:assert/strict";
import { test } from "node:test";
import { extractExpectedTopology } from "./circuit-review-topology.ts";

const materializedTopology = {
  nets: [{ id: "SUPPLY", pins: [{ elementId: "V1", pin: "+" }] }],
  unconnectedPins: [],
};

test("uses materialization topology when no separate validation call was made", () => {
  const topology = extractExpectedTopology([
    {
      name: "materialize_circuit_topology",
      arguments: { spec: { elements: [] }, topology: materializedTopology },
    },
  ]);

  assert.deepEqual(topology, materializedTopology);
});

test("prefers the latest explicit validation topology over materialization", () => {
  const validatedTopology = {
    nets: [{ id: "RETURN", pins: [{ elementId: "V1", pin: "-" }] }],
    unconnectedPins: [],
  };
  const topology = extractExpectedTopology([
    {
      name: "materialize_circuit_topology",
      arguments: { topology: materializedTopology },
    },
    {
      name: "validate_circuit_spec",
      arguments: { expectedTopology: validatedTopology },
    },
  ]);

  assert.deepEqual(topology, validatedTopology);
});

test("returns no topology when neither tool call supplied one", () => {
  assert.equal(
    extractExpectedTopology([
      { name: "validate_circuit_spec", arguments: { spec: { elements: [] } } },
    ]),
    undefined,
  );
});
