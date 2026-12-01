type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isRepairStatus = (value: unknown): value is "idle" | "running" | "staged" | "rejected" =>
  value === "idle" || value === "running" || value === "staged" || value === "rejected";

export function normalizeCircuitBuilderHistorySavedState(value: unknown): unknown {
  if (!isRecord(value) || !isRecord(value.repair)) return value;

  const repair = value.repair;
  const retryAttempt = Number.isInteger(repair.retryAttempt) &&
    (repair.retryAttempt as number) >= 0 &&
    (repair.retryAttempt as number) <= 100
    ? repair.retryAttempt
    : 0;

  return {
    ...value,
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
