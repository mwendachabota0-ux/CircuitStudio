export type CircuitBuildCheckpointState<TPlan> = {
  buildId: string;
  kind: "build-chat" | "playground";
  status: "running" | "paused" | "ready";
  requestFingerprint: string;
  plan: TPlan;
  nextStepIndex: number;
  currentSpec: Record<string, unknown> | null;
  updatedAt: number;
  lastError?: string;
};

export function getNextCircuitBuildStepIndex(
  checkpoint: { nextStepIndex: number } | null | undefined,
): number {
  return checkpoint?.nextStepIndex ?? 0;
}

export function pauseCircuitBuildCheckpoint<TPlan>(
  checkpoint: CircuitBuildCheckpointState<TPlan>,
  lastError: string,
  updatedAt = Date.now(),
): CircuitBuildCheckpointState<TPlan> {
  return {
    ...checkpoint,
    status: "paused",
    updatedAt,
    lastError: lastError.slice(0, 1000),
  };
}

export function advanceCircuitBuildCheckpoint<TPlan>(
  checkpoint: CircuitBuildCheckpointState<TPlan>,
  stepIndex: number,
  validatedSpec: Record<string, unknown>,
  stepCount: number,
  updatedAt = Date.now(),
): CircuitBuildCheckpointState<TPlan> {
  const nextCheckpoint: CircuitBuildCheckpointState<TPlan> = {
    ...checkpoint,
    status: stepIndex + 1 === stepCount ? "ready" : "running",
    nextStepIndex: stepIndex + 1,
    currentSpec: validatedSpec,
    updatedAt,
  };
  delete nextCheckpoint.lastError;
  return nextCheckpoint;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getTopologyValidatedSpec(
  toolResults: unknown[],
): Record<string, unknown> | undefined {
  const latestValidation = [...toolResults]
    .reverse()
    .find((toolResult) =>
      isRecord(toolResult) && toolResult.name === "validate_circuit_spec"
    );
  if (
    !isRecord(latestValidation) ||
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
