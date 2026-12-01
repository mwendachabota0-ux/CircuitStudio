import { CircuitBuilderBuildCheckpointSchema } from "@workspace/api-zod/circuitBuilderBuildCheckpoint";

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isRepairStatus = (value: unknown): value is "idle" | "running" | "staged" | "rejected" =>
  value === "idle" || value === "running" || value === "staged" || value === "rejected";

export function normalizeCircuitBuilderHistorySavedState(value: unknown): unknown {
  if (!isRecord(value)) return value;

  const normalized: UnknownRecord = { ...value };
  const storedCheckpoint = normalized._circuitBuildCheckpoint;
  delete normalized._circuitBuildCheckpoint;

  const publicCheckpoint = CircuitBuilderBuildCheckpointSchema.safeParse(
    normalized.buildCheckpoint,
  );
  const storedPublicCheckpoint = isRecord(storedCheckpoint)
    ? CircuitBuilderBuildCheckpointSchema.safeParse({
        buildId: storedCheckpoint.buildId,
        kind: storedCheckpoint.kind,
        status: storedCheckpoint.status,
        plan: storedCheckpoint.plan,
        nextStepIndex: storedCheckpoint.nextStepIndex,
        updatedAt: storedCheckpoint.updatedAt,
        ...(typeof storedCheckpoint.lastError === "string"
          ? { lastError: storedCheckpoint.lastError.slice(0, 1000) }
          : {}),
      })
    : null;
  if (storedPublicCheckpoint?.success) {
    normalized.buildCheckpoint = storedPublicCheckpoint.data;
  } else if (publicCheckpoint.success) {
    normalized.buildCheckpoint = publicCheckpoint.data;
  } else {
    delete normalized.buildCheckpoint;
  }

  if (!isRecord(normalized.repair)) return normalized;
  const repair = normalized.repair;
  const retryAttempt = Number.isInteger(repair.retryAttempt) &&
    (repair.retryAttempt as number) >= 0 &&
    (repair.retryAttempt as number) <= 100
    ? repair.retryAttempt
    : 0;

  return {
    ...normalized,
    repair: {
      ...repair,
      version: 1,
      status: isRepairStatus(repair.status) ? repair.status : "idle",
      repairDiagnostics: Array.isArray(repair.repairDiagnostics)
        ? repair.repairDiagnostics
        : [],
      retryAttempt,
      externalFixDraft: typeof repair.externalFixDraft === "string"
        ? repair.externalFixDraft.slice(0, 50_000)
        : "",
      composerDraft: typeof repair.composerDraft === "string"
        ? repair.composerDraft.slice(0, 10_000)
        : "",
    },
  };
}
