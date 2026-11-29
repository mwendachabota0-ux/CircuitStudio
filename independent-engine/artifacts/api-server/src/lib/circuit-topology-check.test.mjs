import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import CircuitDraw from "../../../../independent-engine/circuit-draw/src/index.js";
import { getUnsupportedCircuitElementError } from "./circuit-element-type.ts";

const spec = JSON.parse(
  readFileSync(
    new URL(
      "../../../../independent-engine/generated-artifacts/parallel-lamp-different-resistor-values.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

const expectedTopology = {
  nets: [
    {
      id: "SUPPLY",
      pins: [
        { elementId: "B1", pin: "+" },
        { elementId: "S1", pin: "1" },
      ],
    },
    {
      id: "BRANCH_FEED",
      pins: [
        { elementId: "S1", pin: "2" },
        { elementId: "R1", pin: "1" },
        { elementId: "R2", pin: "1" },
      ],
    },
    {
      id: "LAMP_1_SERIES",
      pins: [
        { elementId: "R1", pin: "2" },
        { elementId: "L1", pin: "1" },
      ],
    },
    {
      id: "LAMP_2_SERIES",
      pins: [
        { elementId: "R2", pin: "2" },
        { elementId: "L2", pin: "1" },
      ],
    },
    {
      id: "RETURN",
      pins: [
        { elementId: "L1", pin: "2" },
        { elementId: "L2", pin: "2" },
        { elementId: "B1", pin: "-" },
      ],
    },
  ],
  unconnectedPins: [],
};

test("validates the stored parallel-lamp example and its intended topology", () => {
  const report = CircuitDraw.validate(spec, { requireConnectedWireEnds: true });
  const topologyReport = CircuitDraw.validateTopology(spec, expectedTopology);
  const netlist = CircuitDraw.netlist(spec);

  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.deepEqual(CircuitDraw.layoutWarnings(spec), []);
  assert.deepEqual(topologyReport.errors, []);
  assert.deepEqual(topologyReport.warnings, []);
  assert.deepEqual(
    netlist.nets.find((net) => net.pins.includes("S1.2"))?.pins.sort(),
    ["R1.1", "R2.1", "S1.2"],
  );
  assert.deepEqual(
    netlist.nets.find((net) => net.pins.includes("R1.2"))?.pins.sort(),
    ["L1.1", "R1.2"],
  );
  assert.deepEqual(
    netlist.nets.find((net) => net.pins.includes("R2.2"))?.pins.sort(),
    ["L2.1", "R2.2"],
  );
  assert.deepEqual(
    netlist.nets.find((net) => net.pins.includes("B1.-"))?.pins.sort(),
    ["B1.-", "L1.2", "L2.2"],
  );
});

test("topology validation rejects the previous drawable but miswired circuit", () => {
  const wrongSpec = {
    title: "Parallel Lamp Circuit with Different Resistor Values",
    elements: [
      {
        type: "battery",
        id: "B1",
        label: "B1",
        value: "9V",
        from: [100, 80],
        to: [100, 260],
      },
      { type: "switch", id: "S1", label: "S1", from: [100, 80], to: [200, 80] },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: "1k",
        from: [200, 80],
        to: [260, 80],
      },
      { type: "lamp", id: "L1", label: "L1", from: [260, 80], to: [260, 140] },
      {
        type: "resistor",
        id: "R2",
        label: "R2",
        value: "2.2k",
        from: [200, 80],
        to: [260, 140],
      },
      { type: "lamp", id: "L2", label: "L2", from: [260, 140], to: [260, 200] },
      {
        type: "wire",
        id: "W1",
        points: [
          [260, 200],
          [200, 200],
          [200, 260],
          [100, 260],
        ],
      },
    ],
  };
  const report = CircuitDraw.validate(wrongSpec, {
    requireConnectedWireEnds: true,
  });
  const topologyReport = CircuitDraw.validateTopology(
    wrongSpec,
    expectedTopology,
  );

  assert.deepEqual(report.errors, []);
  assert.ok(topologyReport.errors.length > 0);
});

test("rejects invented node types with guidance to use named topology nets", () => {
  const supportedTypes = ["resistor", "wire", "junction"];
  const error = getUnsupportedCircuitElementError(
    "node",
    "A",
    supportedTypes,
  );

  assert.ok(error);
  assert.match(error, /Unsupported CircuitDraw type "node" for "A"/);
  assert.match(error, /named net in topology\.nets/);
  assert.match(error, /do not add a node element/);
  assert.match(error, /Supported element types: resistor, wire, junction/);
  assert.equal(
    getUnsupportedCircuitElementError("resistor", "R1", supportedTypes),
    undefined,
  );
});

test("suggests CircuitDraw names for uppercase and standard voltage-source aliases", () => {
  const supportedTypes = ["resistor", "switch", "dcsource"];
  const resistorError = getUnsupportedCircuitElementError(
    "RESISTOR",
    "R1",
    supportedTypes,
  );
  const switchError = getUnsupportedCircuitElementError(
    "SWITCH",
    "S1",
    supportedTypes,
  );
  const sourceError = getUnsupportedCircuitElementError(
    "DC_VOLTAGE_SOURCE",
    "V1",
    supportedTypes,
  );

  assert.match(resistorError, /Use "resistor"/);
  assert.match(switchError, /Use "switch"/);
  assert.match(sourceError, /Use "dcsource"/);
  assert.match(sourceError, /pins are "\+" and "-"/);
});
