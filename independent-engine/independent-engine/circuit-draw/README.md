# CircuitDraw

`@workspace/circuit-draw` is the circuit renderer and validation API extracted
from the CircuitStudio browser app. It is an ES module and returns SVG strings;
the browser UI is kept separate from the renderer.

## Run the standalone playground

From the repository root:

```sh
pnpm --filter @workspace/circuit-draw dev
```

Open the local URL printed by Vite. The page starts with a sample circuit,
accepts edited circuit-spec JSON, reports validation findings, and previews the
generated SVG. Press **Ctrl+Enter** (or **Command+Enter**) in the editor to
render.

## Use the module

```ts
import CircuitDraw from "@workspace/circuit-draw";

const report = CircuitDraw.validate(spec);
const svg = CircuitDraw.render(spec);
```

## Build circuits from topology

CircuitDraw is not limited to preset circuits. Provide the component symbols
and their positions, then describe intended connections as named nets. The
engine routes orthogonal wires and verifies that the resulting drawing
preserves those connections:

```ts
const proposal = CircuitDraw.materializeTopology(
  {
    title: "Custom circuit",
    elements: [
      { type: "battery", id: "B1", from: [80, 100], to: [80, 300] },
      { type: "resistor", id: "R1", from: [200, 100], to: [280, 100] },
      { type: "led", id: "D1", from: [360, 100], to: [440, 100] },
    ],
  },
  {
    nets: [
      { id: "SUPPLY", pins: [{ elementId: "B1", pin: "+" }, { elementId: "R1", pin: "1" }] },
      { id: "SIGNAL", pins: [{ elementId: "R1", pin: "2" }, { elementId: "D1", pin: "A" }] },
      { id: "RETURN", pins: [{ elementId: "D1", pin: "K" }, { elementId: "B1", pin: "-" }] },
    ],
    unconnectedPins: [],
  },
);

if (proposal.errors.length) throw new Error(proposal.errors.join("\n"));
const svg = CircuitDraw.render(proposal.spec);
```

The caller chooses components, their positions, values, and intended topology;
CircuitDraw handles wire routing and structural checks, not circuit design or
electrical simulation.

The package depends on `@workspace/circuit-geometry` for supported component
types, schemas, and pin locations. It does not depend on the CircuitStudio UI
or on browser globals.

## Test and build

```sh
pnpm --filter @workspace/circuit-draw test
pnpm --filter @workspace/circuit-draw build
```
