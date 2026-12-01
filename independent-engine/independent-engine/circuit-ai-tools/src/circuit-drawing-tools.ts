import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import CircuitDraw from "@workspace/circuit-draw";
import { CIRCUIT_COMPONENT_REFERENCE } from "@workspace/circuit-geometry";
import {
  searchCircuitExamples,
  type CircuitExample,
} from "./circuit-example-search";
import { getCircuitSpecShapeError } from "./circuit-spec-shape";
import { getUnsupportedCircuitElementError } from "./circuit-element-type";

type JsonObject = Record<string, unknown>;
export type CircuitToolSchema = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: JsonObject;
  };
};

const NON_COMPONENT_TYPES = new Set([
  "wire",
  "junction",
  "crossing",
  "label",
  "box",
]);

const componentReferences = CIRCUIT_COMPONENT_REFERENCE.filter(
  (entry) => !NON_COMPONENT_TYPES.has(entry.type),
);
const componentTypes = componentReferences.map((entry) => entry.type);
const supportedElementTypeList = [
  ...componentTypes,
  ...NON_COMPONENT_TYPES,
];

export const CIRCUIT_ENGINE_PROMPT = [
  "CircuitStudio's local drawing engine is available in this conversation.",
  "When the user gives a parts-and-connections description without a separate question, assume they want a complete CircuitSpec JSON created; do not require them to explicitly ask for code.",
  "Use the circuit tools when the user asks to create, edit, or check a circuit; do not force circuit code into greetings, explanations, or clearly unrelated conversation.",
  "Treat the user's written circuit description as the source of truth for connectivity; a title or a structurally valid drawing does not prove that the requested circuit was built.",
  "CircuitDraw is not a generic SPICE/netlist schema. Use exact lowercase CircuitDraw component types and pin names from get_circuit_component_reference; translate uppercase aliases such as RESISTOR to resistor, SWITCH to switch, and DC_VOLTAGE_SOURCE to dcsource. Do not copy terminal1/terminal2 pin names or a connections array from another format; translate connections into named topology.nets, and pass topology beside spec to materialize_circuit_topology.",
  'Every CircuitDraw tool call must pass spec as an object shaped like { spec: { elements: [...] } }; do not pass an elements array by itself or nest the spec under another property.',
  "Do not invent elements named node, node A, or node B. A branch junction is an electrical net in topology.nets, not a component symbol; represent it by grouping the connected component pins in a named net. Use only component types returned by get_circuit_component_reference. If the user requests an unsupported physical part, report it as unsupported instead of inventing a symbol or pins.",
  "Before placing parts, translate the requested behavior into named pin-to-pin nets. For parallel branches, every branch must connect across the same two junctions; components described as series must share only their intermediate junction. Do not connect a branch to an intermediate point in another branch unless requested.",
  "For a circuit with parallel branches, search for a matching stored example and use it as a wiring pattern, then compare the example and final circuit against the user's written description.",
  "For a new or rewired circuit, get component references, state the intended pin-to-pin nets, then call materialize_circuit_topology with those exact nets.",
  "materialize_circuit_topology requires topology as a sibling of spec: { spec: {...}, topology: { nets: [{ id: 'SUPPLY', pins: [{ elementId: 'B1', pin: '+' }, { elementId: 'R1', pin: '1' }] }], unconnectedPins: [] } }. Never put topology inside spec.",
  "After drafting or changing any CircuitSpec, call validate_circuit_spec before presenting it and include expectedTopology using the nets derived from the user's description.",
  "Inspect the validator's returned netlist and require every expected net to match exactly. If topologyMatches is false or any expected net is absent or contains extra pins, fix the topology, rematerialize, and validate again. Do not treat ok:true for rendering as proof that the requested behavior is wired correctly.",
  "If validation reports multiple errors, keep their original order, fix only the first unresolved error, and call validate_circuit_spec again before touching the next error.",
  "Repeat that single-error repair and revalidation cycle until there are no structural or rendering errors, or clearly report which findings remain unresolved.",
  "Keep tool use, validation findings, topology comparisons, repair attempts, and implementation details internal. In the final answer, give only a concise user-facing outcome or one necessary question, usually one sentence; share detailed reports only when the user asks. Never claim simulation, electrical correctness, or safety.",
  "When a request calls for JSON code, include the complete final CircuitSpec in a fenced json block so it can be copied from chat. Do not change the canvas.",
  "The drawing engine checks structure and rendering; it does not simulate electrical behavior or certify component ratings.",
].join(" ");

export const GROQ_CIRCUIT_ENGINE_PROMPT = CIRCUIT_ENGINE_PROMPT;

const componentReferenceTool: CircuitToolSchema = {
  type: "function",
  function: {
    name: "get_circuit_component_reference",
    description:
      "Read authoritative CircuitDraw component properties, pin names, pin locations, and connection rules before creating a topology. Request only the component types needed.",
    parameters: {
      type: "object",
      properties: {
        types: {
          type: "array",
          minItems: 1,
          maxItems: 16,
          items: { type: "string", enum: componentTypes },
        },
      },
      required: ["types"],
      additionalProperties: false,
    },
  },
};

const circuitExampleSearchTool: CircuitToolSchema = {
  type: "function",
  function: {
    name: "search_circuit_examples",
    description:
      "Search stored, engine-checked CircuitSpec examples for patterns of parts and connections. Examples are references only; adapt them to the user's request and validate the final spec.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          minLength: 1,
          maxLength: 160,
          description:
            "Describe the parts or connection pattern to find, such as battery LED resistor or two transistor inputs.",
        },
        componentTypes: {
          type: "array",
          maxItems: 8,
          items: { type: "string" },
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 2,
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
};

const pinSchema = {
  type: "object",
  properties: {
    elementId: { type: "string", minLength: 1 },
    pin: { type: "string", minLength: 1 },
  },
  required: ["elementId", "pin"],
  additionalProperties: false,
};

const topologySchema = {
  type: "object",
  properties: {
    nets: {
      type: "array",
      minItems: 1,
      maxItems: 60,
      items: {
        type: "object",
        properties: {
          id: { type: "string", minLength: 1 },
          pins: {
            type: "array",
            minItems: 2,
            maxItems: 80,
            items: pinSchema,
          },
        },
        required: ["id", "pins"],
        additionalProperties: false,
      },
    },
    unconnectedPins: {
      type: "array",
      maxItems: 80,
      items: pinSchema,
    },
  },
  additionalProperties: false,
};

const elementSchema = {
  type: "object",
  properties: {
    type: { type: "string", enum: componentTypes },
    id: { type: "string", minLength: 1 },
    from: {
      type: "array",
      items: { type: "number" },
      minItems: 2,
      maxItems: 2,
    },
    to: {
      type: "array",
      items: { type: "number" },
      minItems: 2,
      maxItems: 2,
    },
    at: {
      type: "array",
      items: { type: "number" },
      minItems: 2,
      maxItems: 2,
    },
    label: { type: "string" },
    value: { type: "string" },
    closed: { type: "boolean" },
  },
  required: ["type", "id"],
  additionalProperties: true,
};

const materializeTopologyTool: CircuitToolSchema = {
  type: "function",
  function: {
    name: "materialize_circuit_topology",
    description:
      "Use CircuitDraw to route orthogonal wires from placed components and named electrical nets, then validate and render the resulting circuit. Provide components without manually drawn wires; the tool returns the complete CircuitSpec JSON.",
    parameters: {
      type: "object",
      properties: {
        spec: {
          type: "object",
          properties: {
            title: { type: "string", minLength: 1 },
            elements: {
              type: "array",
              minItems: 1,
              maxItems: 40,
              items: elementSchema,
            },
          },
          required: ["elements"],
          additionalProperties: true,
        },
        topology: {
          ...topologySchema,
          description:
            "Required by the local executor, even though it is optional in the provider schema so an incomplete call can be returned as a recoverable tool error. Pass it beside spec, not inside spec. Include nets and unconnectedPins.",
        },
      },
      additionalProperties: false,
    },
  },
};

const validateSpecTool: CircuitToolSchema = {
  type: "function",
  function: {
    name: "validate_circuit_spec",
    description:
      "Validate and render a CircuitSpec, return its actual pin netlist, and optionally compare that netlist against expectedTopology derived from the user's description. Always include expectedTopology when creating or changing a circuit so wiring intent is checked, not just renderability.",
    parameters: {
      type: "object",
      properties: {
        spec: {
          type: "object",
          properties: {
            title: { type: "string" },
            elements: {
              type: "array",
              minItems: 1,
              maxItems: 80,
              items: { type: "object", additionalProperties: true },
            },
          },
          required: ["elements"],
          additionalProperties: true,
        },
        expectedTopology: {
          ...topologySchema,
          description:
            "The exact expected pin groups translated from the user's description. Each listed net must match one actual net exactly.",
        },
      },
      required: ["spec", "expectedTopology"],
      additionalProperties: false,
    },
  },
};

export const CIRCUIT_DRAWING_TOOLS: CircuitToolSchema[] = [
  circuitExampleSearchTool,
  componentReferenceTool,
  materializeTopologyTool,
  validateSpecTool,
];

export const GROQ_CIRCUIT_DRAWING_TOOLS = CIRCUIT_DRAWING_TOOLS;

const MAX_TOOL_ARGUMENT_CHARS = 24_000;
const MAX_CIRCUIT_ELEMENTS = 80;
const MAX_FINAL_SPEC_CHARS = 9_000;
const MAX_TOOL_DIAGNOSTICS = 30;
const MAX_EXAMPLE_FILES = 40;
const MAX_EXAMPLE_FILE_BYTES = 36_000;
const MAX_EXAMPLE_SPEC_CHARS = 7_000;

function getCircuitExamplesDirectory(): string {
  const candidates = [
    resolve(process.cwd(), "independent-engine/generated-artifacts"),
    resolve(process.cwd(), "../../independent-engine/generated-artifacts"),
    resolve(process.cwd(), "independent-engine/independent-engine/generated-artifacts"),
    resolve(process.cwd(), "../../independent-engine/independent-engine/generated-artifacts"),
  ];
  const directory = candidates.find((candidate) => existsSync(candidate));
  if (!directory) {
    throw new Error("Stored CircuitDraw examples are unavailable in this runtime.");
  }
  return directory;
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 600) : "Unknown engine error.";
}

function readSpec(args: unknown): JsonObject {
  if (!isJsonObject(args) || !isJsonObject(args.spec)) {
    throw new Error(
      'The tool call must pass spec as an object shaped like { spec: { elements: [...] } }.',
    );
  }

  const spec = args.spec;
  const shapeError = getCircuitSpecShapeError(spec);
  if (shapeError) {
    throw new Error(shapeError);
  }
  const elements = spec.elements;
  if (!Array.isArray(elements)) {
    throw new Error(
      'The spec must be an object with an "elements" array. Pass it as { spec: { elements: [...] } }.',
    );
  }
  if (elements.length > MAX_CIRCUIT_ELEMENTS) {
    throw new Error(`A circuit spec may contain at most ${MAX_CIRCUIT_ELEMENTS} elements.`);
  }
  for (const element of elements) {
    if (isJsonObject(element) && typeof element.type === "string") {
      const elementName =
        typeof element.label === "string"
          ? element.label
          : typeof element.id === "string"
            ? element.id
            : "unnamed element";
      const error = getUnsupportedCircuitElementError(
        element.type,
        elementName,
        supportedElementTypeList,
      );
      if (error) {
        throw new Error(error);
      }
    }
  }
  if (JSON.stringify(spec).length > MAX_TOOL_ARGUMENT_CHARS) {
    throw new Error("The circuit spec is too large for this drawing tool.");
  }
  return spec;
}

function validateAndRender(spec: JsonObject): {
  errors: string[];
  warnings: string[];
  rendered: boolean;
} {
  const shapeError = getCircuitSpecShapeError(spec);
  if (shapeError) {
    return { errors: [shapeError], warnings: [], rendered: false };
  }

  const report = CircuitDraw.validate(spec, { requireConnectedWireEnds: true });
  const errors = report.errors.map((error) =>
    error === 'The spec must be an object with an "elements" array.'
      ? 'CircuitDraw rejected the spec shape after API preflight. Pass a plain CircuitSpec object under the tool field "spec", with a non-empty "elements" array.'
      : error,
  );
  const warnings = [
    ...report.warnings,
    ...CircuitDraw.layoutWarnings(spec),
  ];
  let rendered = false;

  if (errors.length === 0) {
    try {
      CircuitDraw.render(spec);
      rendered = true;
    } catch (error) {
      errors.push(`Renderer rejected the circuit: ${formatError(error)}`);
    }
  }

  return {
    errors: [...new Set(errors)].slice(0, MAX_TOOL_DIAGNOSTICS),
    warnings: [...new Set(warnings)].slice(0, MAX_TOOL_DIAGNOSTICS),
    rendered,
  };
}

function getComponentReference(args: unknown): JsonObject {
  if (!isJsonObject(args) || !Array.isArray(args.types)) {
    throw new Error("Request the component types whose pin references are needed.");
  }
  const requestedTypes = args.types.filter(
    (type): type is string => typeof type === "string",
  );
  if (requestedTypes.length === 0 || requestedTypes.length > 16) {
    throw new Error("Request between 1 and 16 component types.");
  }

  const references = componentReferences
    .filter((entry) => requestedTypes.includes(entry.type))
    .map((entry) => ({
      type: entry.type,
      requiredProperties: entry.requiredProperties,
      optionalProperties: entry.optionalProperties,
      pinCount: entry.pinCount,
      pinNames: entry.pinNames,
      pinPositions: entry.pinPositions,
      connectionRules: entry.connectionRules,
      validation: entry.validation,
    }));

  return {
    references,
    unsupportedTypes: requestedTypes.filter(
      (type) => !componentTypes.includes(type),
    ),
  };
}

function loadCircuitExamples(): CircuitExample[] {
  const directory = getCircuitExamplesDirectory();
  const filenames = readdirSync(directory)
    .filter((filename) => filename.toLowerCase().endsWith(".json"))
    .sort()
    .slice(0, MAX_EXAMPLE_FILES);
  const examples: CircuitExample[] = [];

  for (const filename of filenames) {
    const filePath = resolve(directory, filename);
    const stats = statSync(filePath);
    if (!stats.isFile() || stats.size > MAX_EXAMPLE_FILE_BYTES) {
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(filePath, "utf8"));
    } catch {
      continue;
    }
    if (
      !isJsonObject(parsed) ||
      typeof parsed.title !== "string" ||
      !Array.isArray(parsed.elements)
    ) {
      continue;
    }

    const review = validateAndRender(parsed);
    if (review.errors.length > 0) {
      continue;
    }

    const types = [
      ...new Set(
        parsed.elements.flatMap((element) =>
          isJsonObject(element) && typeof element.type === "string"
            ? [element.type]
            : [],
        ),
      ),
    ];
    examples.push({
      id: filename.replace(/\.json$/i, ""),
      title: parsed.title,
      componentTypes: types,
      spec: parsed,
    });
  }
  return examples;
}

function searchStoredCircuitExamples(args: unknown): JsonObject {
  if (!isJsonObject(args) || typeof args.query !== "string") {
    throw new Error("Provide a query describing the example or connection pattern.");
  }
  const requestedTypes = Array.isArray(args.componentTypes)
    ? args.componentTypes.filter((type): type is string => typeof type === "string")
    : [];
  const limit =
    typeof args.limit === "number" && Number.isInteger(args.limit)
      ? Math.min(2, Math.max(1, args.limit))
      : 2;
  const examples = loadCircuitExamples();
  const retrievableExamples = examples.filter(
    (example) => JSON.stringify(example.spec).length <= MAX_EXAMPLE_SPEC_CHARS,
  );
  const matches = searchCircuitExamples(
    retrievableExamples,
    args.query,
    requestedTypes,
    limit,
  );

  return {
    referenceOnly: true,
    guidance:
      "Use these as patterns for valid component placement and wiring. Adapt connections to the user's requirements, confirm pin names with the component reference tool, then independently materialize and validate the final spec.",
    examples: matches.map(({ id, title, componentTypes, spec }) => ({
      id,
      title,
      componentTypes,
      spec,
    })),
    ...(matches.length === 0
      ? {
          availableExamples: examples.map(({ id, title, componentTypes }) => ({
            id,
            title,
            componentTypes,
            retrievable:
              JSON.stringify(examples.find((example) => example.id === id)?.spec)
                .length <= MAX_EXAMPLE_SPEC_CHARS,
          })),
        }
      : {}),
  };
}

function materializeTopology(args: unknown): JsonObject {
  const spec = readSpec(args);
  if (!isJsonObject(args) || !isJsonObject(args.topology)) {
    throw new Error(
      "The topology field is missing. Pass topology beside spec as { nets: [{ id: \"SUPPLY\", pins: [{ elementId: \"B1\", pin: \"+\" }, { elementId: \"R1\", pin: \"1\" }] }], unconnectedPins: [] }. Do not place topology inside spec.",
    );
  }
  const result = CircuitDraw.materializeTopology(spec, args.topology);
  const errors = [...result.errors];
  const warnings = [...result.warnings];
  const completeSpec = isJsonObject(result.spec) ? result.spec : undefined;
  const outputShapeError = getCircuitSpecShapeError(completeSpec);
  if (errors.length === 0 && outputShapeError) {
    errors.push(`CircuitDraw returned an invalid materialized spec: ${outputShapeError}`);
  }
  let rendered = false;

  if (errors.length === 0 && completeSpec) {
    const report = validateAndRender(completeSpec);
    errors.push(...report.errors);
    warnings.push(...report.warnings);
    rendered = report.rendered;
  }

  if (completeSpec) {
    const serializedSpec = JSON.stringify(completeSpec, null, 2);
    if (serializedSpec.length > MAX_FINAL_SPEC_CHARS) {
      errors.push(
        `The generated JSON is ${serializedSpec.length} characters. Simplify the circuit or split it into smaller sections so the final code fits in chat.`,
      );
    }
  }

  const netlist =
    errors.length === 0 && rendered && completeSpec
      ? CircuitDraw.netlist(completeSpec)
      : undefined;

  return {
    ok: errors.length === 0 && rendered,
    spec: errors.length === 0 && rendered ? completeSpec : undefined,
    netlist,
    errors: [...new Set(errors)].slice(0, MAX_TOOL_DIAGNOSTICS),
    warnings: [...new Set(warnings)].slice(0, MAX_TOOL_DIAGNOSTICS),
    rendered,
    scope:
      "CircuitDraw validates structure, rendering, and declared pin-to-net topology; it does not simulate electrical behavior or certify component ratings.",
  };
}

function validateCircuitSpec(args: unknown): JsonObject {
  const spec = readSpec(args);
  const result = validateAndRender(spec);
  const expectedTopology =
    isJsonObject(args) && args.expectedTopology !== undefined
      ? args.expectedTopology
      : undefined;
  const netlist =
    result.errors.length === 0 && result.rendered
      ? CircuitDraw.netlist(spec)
      : undefined;
  const topologyReport =
    expectedTopology !== undefined && netlist
      ? CircuitDraw.validateTopology(spec, expectedTopology)
      : undefined;
  const topologyErrors =
    topologyReport?.errors ??
    (expectedTopology === undefined
      ? ["Expected topology was not supplied, so circuit intent was not checked."]
      : []);
  const topologyWarnings = topologyReport?.warnings ?? [];
  const topologyChecked = topologyReport !== undefined;
  const ok =
    result.errors.length === 0 &&
    result.rendered &&
    topologyChecked &&
    topologyErrors.length === 0;

  return {
    ok,
    errors: result.errors,
    warnings: result.warnings,
    rendered: result.rendered,
    netlist,
    topologyChecked,
    topologyMatches: topologyChecked ? topologyErrors.length === 0 : false,
    topologyErrors,
    topologyWarnings,
    scope:
      "CircuitDraw validates structure, rendering, and declared pin-to-net topology; it does not simulate electrical behavior or certify component ratings.",
  };
}

export function executeCircuitDrawingTool(
  name: string,
  args: unknown,
): JsonObject {
  try {
    switch (name) {
      case "search_circuit_examples":
        return searchStoredCircuitExamples(args);
      case "get_circuit_component_reference":
        return getComponentReference(args);
      case "materialize_circuit_topology":
        return materializeTopology(args);
      case "validate_circuit_spec":
        return validateCircuitSpec(args);
      default:
        return { ok: false, error: "Unknown CircuitDraw tool." };
    }
  } catch (error) {
    return { ok: false, error: formatError(error) };
  }
}
