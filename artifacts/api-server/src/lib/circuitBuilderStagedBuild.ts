import {
  CIRCUIT_DRAWING_TOOLS,
  executeCircuitDrawingTool,
  GeminiCircuitToolLimitError,
  runGeminiToolLoop,
  toGeminiFunctionDeclarations,
  type GeminiContent,
  type GeminiPart,
  type GeminiToolCallOptions,
} from "@workspace/circuit-ai-tools";
import {
  buildCircuitBuildStepPrompt,
  createCircuitBuildBreakdown,
  splitCircuitBuildDescription,
  type CircuitBuildBreakdown,
} from "./circuitBuilderBreakdown";

const MAX_ROUNDS_PER_STAGE = 14;
const MAX_ROUNDS_PER_BUILD = 40;
const MAX_TOOL_CALLS_PER_BUILD = 48;

export class CircuitBuildStageValidationError extends Error {
  constructor() {
    super("The staged circuit did not pass final topology validation.");
    this.name = "CircuitBuildStageValidationError";
  }
}

type CircuitToolResultSummary = {
  name: string;
  arguments: unknown;
  result: unknown;
};

export type CircuitBuildStepCompleter = (
  contents: GeminiContent[],
  options: GeminiToolCallOptions,
) => Promise<{ parts: GeminiPart[] }>;

export type CircuitBuildStageResult = {
  plan: CircuitBuildBreakdown;
  plannerKeyNumber: number;
  reply: string;
  spec: Record<string, unknown> | null;
  rounds: number;
  toolCalls: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseCircuitSpecBlock(reply: string): {
  start: number;
  end: number;
  spec: Record<string, unknown>;
} | undefined {
  const fencedBlocks = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fencedBlocks.exec(reply)) !== null) {
    try {
      const parsed: unknown = JSON.parse(match[1]);
      if (
        isRecord(parsed) &&
        Array.isArray(parsed.elements) &&
        typeof parsed.title === "string"
      ) {
        return {
          start: match.index,
          end: match.index + match[0].length,
          spec: parsed,
        };
      }
    } catch {
      // Ignore non-JSON code blocks and keep looking for a complete CircuitSpec.
    }
  }
  return undefined;
}

export function includeValidatedCircuitSpec(
  reply: string,
  spec: Record<string, unknown>,
): string {
  const code = `\`\`\`json\n${JSON.stringify(spec, null, 2)}\n\`\`\``;
  const existing = parseCircuitSpecBlock(reply);
  if (!existing) {
    return `${reply.trim()}\n\n${code}`.trim();
  }
  return `${reply.slice(0, existing.start)}${code}${reply.slice(existing.end)}`.trim();
}

function getSuccessfulMaterializedSpec(
  toolResults: CircuitToolResultSummary[],
): Record<string, unknown> | undefined {
  for (let index = toolResults.length - 1; index >= 0; index -= 1) {
    const toolResult = toolResults[index];
    if (
      toolResult.name !== "materialize_circuit_topology" ||
      !isRecord(toolResult.result) ||
      toolResult.result.ok !== true ||
      !isRecord(toolResult.result.spec) ||
      !Array.isArray(toolResult.result.spec.elements)
    ) {
      continue;
    }
    return toolResult.result.spec;
  }
  return undefined;
}

function getTopologyValidatedSpec(
  toolResults: CircuitToolResultSummary[],
): Record<string, unknown> | undefined {
  const latestValidation = [...toolResults]
    .reverse()
    .find((toolResult) => toolResult.name === "validate_circuit_spec");
  if (
    !latestValidation ||
    !isRecord(latestValidation.result) ||
    latestValidation.result.ok !== true ||
    latestValidation.result.topologyChecked !== true ||
    latestValidation.result.topologyMatches !== true ||
    !isRecord(latestValidation.arguments) ||
    !isRecord(latestValidation.arguments.spec) ||
    !Array.isArray(latestValidation.arguments.spec.elements)
  ) {
    return undefined;
  }
  return latestValidation.arguments.spec;
}

function buildTopologyRepairPrompt(
  toolResults: CircuitToolResultSummary[],
): string {
  const latestValidation = [...toolResults]
    .reverse()
    .find((toolResult) => toolResult.name === "validate_circuit_spec");
  const result = isRecord(latestValidation?.result)
    ? latestValidation.result
    : undefined;
  const findings = [
    ...(Array.isArray(result?.errors) ? result.errors : []),
    ...(Array.isArray(result?.topologyErrors) ? result.topologyErrors : []),
  ]
    .filter((finding): finding is string => typeof finding === "string")
    .map((finding) => finding.slice(0, 500))
    .slice(0, 12);

  return [
    "Circuit Studio has not accepted this phase because the latest final topology validation did not pass. Do not provide a completion message yet.",
    "Continue from the complete current CircuitSpec and the user's original requirements. Repair the reported findings, rematerialize the circuit if its connections change, then call validate_circuit_spec again with expectedTopology derived from the user's request.",
    "Only finish this phase after the latest validate_circuit_spec result has ok:true, topologyChecked:true, and topologyMatches:true. Do not claim completion if validation still fails.",
    findings.length > 0
      ? `Latest validation findings:\n- ${findings.join("\n- ")}`
      : "No detailed findings were returned by the latest validation. Inspect the current spec and call validate_circuit_spec with the complete expected topology.",
  ].join("\n\n");
}

export async function runStagedCircuitBuild(options: {
  description: string;
  signal: AbortSignal;
  complete: CircuitBuildStepCompleter;
  phaseContextText?: string;
}): Promise<CircuitBuildStageResult> {
  const planned = await createCircuitBuildBreakdown(
    options.description,
    options.signal,
  );
  const { currentSpecText } = splitCircuitBuildDescription(options.description);
  let workingSpecText = currentSpecText;
  let totalRounds = 0;
  let totalToolCalls = 0;
  let finalReply = "";
  let finalValidatedSpec: Record<string, unknown> | undefined;
  const tools = toGeminiFunctionDeclarations(CIRCUIT_DRAWING_TOOLS);

  for (
    let stepIndex = 0;
    stepIndex < planned.plan.steps.length;
    stepIndex += 1
  ) {
    let phaseRounds = 0;
    const phaseToolResults: CircuitToolResultSummary[] = [];
    let contents: GeminiContent[] = [{
      role: "user",
      parts: [{
        text: buildCircuitBuildStepPrompt(
          planned.plan,
          stepIndex,
          workingSpecText,
          options.phaseContextText,
        ),
      }],
    }];
    let validatedSpec: Record<string, unknown> | undefined;

    while (!validatedSpec) {
      const remainingRounds = MAX_ROUNDS_PER_BUILD - totalRounds;
      const remainingToolCalls = MAX_TOOL_CALLS_PER_BUILD - totalToolCalls;
      const remainingPhaseRounds = MAX_ROUNDS_PER_STAGE - phaseRounds;
      if (remainingRounds < 1) {
        throw new GeminiCircuitToolLimitError("rounds", MAX_ROUNDS_PER_BUILD);
      }
      if (remainingToolCalls < 1) {
        throw new GeminiCircuitToolLimitError("calls", MAX_TOOL_CALLS_PER_BUILD);
      }
      if (remainingPhaseRounds < 1) {
        throw new GeminiCircuitToolLimitError("rounds", MAX_ROUNDS_PER_STAGE);
      }

      const generated = await runGeminiToolLoop({
        contents,
        tools,
        executeTool: executeCircuitDrawingTool,
        complete: options.complete,
        maxRounds: Math.min(remainingPhaseRounds, remainingRounds),
        maxToolCalls: remainingToolCalls,
      });
      if (options.signal.aborted) {
        return {
          plan: planned.plan,
          plannerKeyNumber: planned.plannerKeyNumber,
          reply: "",
          spec: null,
          rounds: totalRounds,
          toolCalls: totalToolCalls,
        };
      }

      phaseRounds += generated.rounds;
      totalRounds += generated.rounds;
      totalToolCalls += generated.toolResults.length;
      phaseToolResults.push(...generated.toolResults);
      finalReply = generated.content;
      validatedSpec = getTopologyValidatedSpec(phaseToolResults);
      if (validatedSpec) break;

      const materializedSpec = getSuccessfulMaterializedSpec(phaseToolResults);
      const hasValidationAttempt = phaseToolResults.some(
        (result) => result.name === "validate_circuit_spec",
      );
      if (
        !materializedSpec &&
        !parseCircuitSpecBlock(finalReply) &&
        !hasValidationAttempt
      ) {
        return {
          plan: planned.plan,
          plannerKeyNumber: planned.plannerKeyNumber,
          reply: finalReply,
          spec: null,
          rounds: totalRounds,
          toolCalls: totalToolCalls,
        };
      }

      if (phaseRounds >= MAX_ROUNDS_PER_STAGE) {
        throw new GeminiCircuitToolLimitError("rounds", MAX_ROUNDS_PER_STAGE);
      }
      contents = [
        ...generated.contents,
        { role: "user", parts: [{ text: buildTopologyRepairPrompt(phaseToolResults) }] },
      ];
    }

    workingSpecText = JSON.stringify(validatedSpec, null, 2);
    finalValidatedSpec = validatedSpec;
  }

  if (!finalValidatedSpec) throw new CircuitBuildStageValidationError();
  return {
    plan: planned.plan,
    plannerKeyNumber: planned.plannerKeyNumber,
    reply: finalReply,
    spec: finalValidatedSpec,
    rounds: totalRounds,
    toolCalls: totalToolCalls,
  };
}
