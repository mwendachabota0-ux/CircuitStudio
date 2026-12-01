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
import {
  advanceCircuitBuildCheckpoint,
  getNextCircuitBuildStepIndex,
  getTopologyValidatedSpec,
  pauseCircuitBuildCheckpoint,
} from "./circuitBuilderStageCheckpoint.ts";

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
  plannerKeyNumber?: number;
  reply: string;
  spec: Record<string, unknown> | null;
  rounds: number;
  toolCalls: number;
};

export type CircuitBuildStageCheckpoint = {
  buildId: string;
  kind: "build-chat" | "playground";
  status: "running" | "paused" | "ready";
  requestFingerprint: string;
  plan: CircuitBuildBreakdown;
  nextStepIndex: number;
  currentSpec: Record<string, unknown> | null;
  updatedAt: number;
  lastError?: string;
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

function findCircuitSpecCodeBlock(reply: string): {
  start: number;
  end: number;
  spec: Record<string, unknown>;
} | undefined {
  const fencedBlocks = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fencedBlocks.exec(reply)) !== null) {
    try {
      const parsed: unknown = JSON.parse(match[1]);
      if (isRecord(parsed) && Array.isArray(parsed.elements)) {
        return {
          start: match.index,
          end: match.index + match[0].length,
          spec: parsed,
        };
      }
    } catch {
      // Ignore non-JSON code blocks and keep looking for a CircuitSpec.
    }
  }
  return undefined;
}

export function includeValidatedCircuitSpec(
  reply: string,
  spec: Record<string, unknown>,
): string {
  const title = typeof spec.title === "string" ? spec.title.trim() : "";
  const completeSpec = {
    ...spec,
    title: title || "Generated circuit",
  };
  const code = `\`\`\`json\n${JSON.stringify(completeSpec, null, 2)}\n\`\`\``;
  const existing = findCircuitSpecCodeBlock(reply);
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
  checkpointIdentity: Pick<
    CircuitBuildStageCheckpoint,
    "buildId" | "kind" | "requestFingerprint"
  >;
  resumeCheckpoint?: CircuitBuildStageCheckpoint;
  onCheckpoint: (checkpoint: CircuitBuildStageCheckpoint) => Promise<void>;
}): Promise<CircuitBuildStageResult> {
  const planned = options.resumeCheckpoint
    ? { plan: options.resumeCheckpoint.plan, plannerKeyNumber: undefined }
    : await createCircuitBuildBreakdown(options.description, options.signal);
  const { currentSpecText } = splitCircuitBuildDescription(options.description);
  let currentSpec = options.resumeCheckpoint?.currentSpec ?? null;
  if (!options.resumeCheckpoint && currentSpecText) {
    try {
      const parsed: unknown = JSON.parse(currentSpecText);
      if (isRecord(parsed) && Array.isArray(parsed.elements)) currentSpec = parsed;
    } catch {
      currentSpec = null;
    }
  }
  let workingSpecText = currentSpec
    ? JSON.stringify(currentSpec, null, 2)
    : currentSpecText;
  let totalRounds = 0;
  let totalToolCalls = 0;
  let finalReply = "";
  let nextStepIndex = getNextCircuitBuildStepIndex(options.resumeCheckpoint);
  let finalValidatedSpec = nextStepIndex === planned.plan.steps.length
    ? currentSpec ?? undefined
    : undefined;
  let latestCheckpoint: CircuitBuildStageCheckpoint = {
    ...options.checkpointIdentity,
    status: nextStepIndex === planned.plan.steps.length ? "ready" : "running",
    plan: planned.plan,
    nextStepIndex,
    currentSpec,
    updatedAt: Date.now(),
  };
  const saveCheckpoint = async (
    checkpoint: CircuitBuildStageCheckpoint,
  ): Promise<void> => {
    latestCheckpoint = checkpoint;
    await options.onCheckpoint(checkpoint);
  };
  const pauseCheckpoint = async (lastError: string): Promise<void> => {
    await saveCheckpoint(
      pauseCircuitBuildCheckpoint(latestCheckpoint, lastError),
    );
  };

  if (
    nextStepIndex < 0 ||
    nextStepIndex > planned.plan.steps.length ||
    (nextStepIndex > 0 && !currentSpec)
  ) {
    throw new Error("The saved circuit-build checkpoint is incomplete.");
  }
  await saveCheckpoint(latestCheckpoint);

  if (options.signal.aborted) {
    await pauseCheckpoint("The build was stopped before its next phase passed validation.");
    return {
      plan: planned.plan,
      ...(planned.plannerKeyNumber === undefined
        ? {}
        : { plannerKeyNumber: planned.plannerKeyNumber }),
      reply: "",
      spec: null,
      rounds: totalRounds,
      toolCalls: totalToolCalls,
    };
  }

  const tools = toGeminiFunctionDeclarations(CIRCUIT_DRAWING_TOOLS);

  for (
    let stepIndex = nextStepIndex;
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
        await pauseCheckpoint(
          "The build was stopped before this phase passed validation.",
        );
        return {
          plan: planned.plan,
          ...(planned.plannerKeyNumber === undefined
            ? {}
            : { plannerKeyNumber: planned.plannerKeyNumber }),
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
        await pauseCheckpoint(
          "This phase needs a clarification before it can be validated.",
        );
        return {
          plan: planned.plan,
          ...(planned.plannerKeyNumber === undefined
            ? {}
            : { plannerKeyNumber: planned.plannerKeyNumber }),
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
    currentSpec = validatedSpec;
    finalValidatedSpec = validatedSpec;
    nextStepIndex = stepIndex + 1;
    await saveCheckpoint(
      advanceCircuitBuildCheckpoint(
        latestCheckpoint,
        stepIndex,
        currentSpec,
        planned.plan.steps.length,
      ),
    );
  }

  if (!finalValidatedSpec) throw new CircuitBuildStageValidationError();
  return {
    plan: planned.plan,
    ...(planned.plannerKeyNumber === undefined
      ? {}
      : { plannerKeyNumber: planned.plannerKeyNumber }),
    reply: finalReply,
    spec: finalValidatedSpec,
    rounds: totalRounds,
    toolCalls: totalToolCalls,
  };
}
