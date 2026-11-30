import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { searchCircuitExamples } from "./circuit-example-search.ts";

const parallelLampSpec = JSON.parse(
  readFileSync(
    new URL(
      "../../../../independent-engine/generated-artifacts/parallel-lamp-different-resistor-values.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

const examples = [
  {
    id: "simple-battery-switch-bulb",
    title: "Simple Battery, Switch and Light Bulb Circuit",
    componentTypes: ["battery", "switch", "lamp", "wire"],
    spec: {},
  },
  {
    id: "dual-power-diode-or",
    title: "Dual 9 V Diode OR-ing Supply",
    componentTypes: ["battery", "diode", "resistor", "led", "wire"],
    spec: {},
  },
  {
    id: "two-input-npn-transistor-or-gate",
    title: "Two-Input NPN Transistor OR Gate",
    componentTypes: ["terminal", "resistor", "npn", "wire"],
    spec: {},
  },
  {
    id: "parallel-lamp-different-resistor-values",
    title: parallelLampSpec.title,
    componentTypes: [
      ...new Set(parallelLampSpec.elements.map((element) => element.type)),
    ],
    spec: parallelLampSpec,
  },
];

test("ranks examples using requested components and connection-related query terms", () => {
  const result = searchCircuitExamples(
    examples,
    "battery connected to LED through resistor",
    ["battery", "led", "resistor"],
  );

  assert.equal(result[0]?.id, "dual-power-diode-or");
});

test("returns no unrelated example when nothing matches", () => {
  assert.deepEqual(
    searchCircuitExamples(examples, "potentiometer brightness control", [
      "potentiometer",
    ]),
    [],
  );
});

test("limits results to at most two and skips queries with no useful terms", () => {
  assert.equal(
    searchCircuitExamples(examples, "battery and resistor", [], 8).length,
    2,
  );
  assert.deepEqual(searchCircuitExamples(examples, "and the of"), []);
});

test("finds the stored parallel-lamp reference for two series branches", () => {
  const result = searchCircuitExamples(
    examples,
    "parallel lamp branches with series resistors",
    ["battery", "switch", "resistor", "lamp"],
    1,
  );

  assert.equal(result[0]?.id, "parallel-lamp-different-resistor-values");
});
