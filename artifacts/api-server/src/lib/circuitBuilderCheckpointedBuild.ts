import { createHash } from "node:crypto";
import {
  getOwnedCircuitBuilderBuildCheckpoint,
  saveOwnedCircuitBuilderBuildCheckpoint,
  type StoredCircuitBuilderBuildCheckpoint,
} from "./circuitBuilderCheckpointStore.ts";
import {
  runStagedCircuitBuild,
  type CircuitBuildStageCheckpoint,
  type CircuitBuildStageResult,
  type CircuitBuildStepCompleter,
} from "./circuitBuilderStagedBuild.ts";

export type CircuitBuilderBuildKind = "build-chat" | "playground";

export class CircuitBuilderCheckpointRequiredError extends Error {
  constructor() {
    super("A saved conversation is required to retain complex-build progress.");
    this.name = "CircuitBuilderCheckpointRequiredError";
  }
}

export class CircuitBuilderCheckpointConflictError extends Error {
  constructor() {
    super("A different complex build is already saved in this conversation.");
    this.name = "CircuitBuilderCheckpointConflictError";
  }
}

export class CircuitBuilderCheckpointUnavailableError extends Error {
  constructor() {
    super("Circuit Studio could not save this build's recovery checkpoint.");
    this.name = "CircuitBuilderCheckpointUnavailableError";
  }
}

function fingerprintBuild(kind: CircuitBuilderBuildKind, description: string): string {
  return createHash("sha256")
    .update(kind)
    .update("\0")
    .update(description)
    .digest("hex");
}

export async function runCheckpointedCircuitBuild(options: {
  userId: string;
  sessionId?: string;
  buildId?: string;
  kind: CircuitBuilderBuildKind;
  description: string;
  signal: AbortSignal;
  complete: CircuitBuildStepCompleter;
  phaseContextText?: string;
  initialSession: {
    title: string;
    savedState: unknown;
    currentSpec: unknown;
    createdAt: Date;
  };
}): Promise<CircuitBuildStageResult> {
  if (!options.sessionId || !options.buildId) {
    throw new CircuitBuilderCheckpointRequiredError();
  }

  const requestFingerprint = fingerprintBuild(options.kind, options.description);
  let existing: StoredCircuitBuilderBuildCheckpoint | null;
  try {
    existing = await getOwnedCircuitBuilderBuildCheckpoint(
      options.userId,
      options.sessionId,
    );
  } catch {
    throw new CircuitBuilderCheckpointUnavailableError();
  }

  if (
    existing &&
    (existing.buildId !== options.buildId ||
      existing.requestFingerprint !== requestFingerprint)
  ) {
    throw new CircuitBuilderCheckpointConflictError();
  }

  let latestCheckpoint = existing;
  const persist = async (checkpoint: CircuitBuildStageCheckpoint) => {
    const stored: StoredCircuitBuilderBuildCheckpoint = {
      ...checkpoint,
      requestFingerprint,
      currentSpec: checkpoint.currentSpec,
    };
    try {
      await saveOwnedCircuitBuilderBuildCheckpoint(
        options.userId,
        options.sessionId!,
        stored,
        options.initialSession,
      );
      latestCheckpoint = stored;
    } catch {
      throw new CircuitBuilderCheckpointUnavailableError();
    }
  };

  try {
    return await runStagedCircuitBuild({
      description: options.description,
      signal: options.signal,
      complete: options.complete,
      ...(options.phaseContextText
        ? { phaseContextText: options.phaseContextText }
        : {}),
      checkpointIdentity: {
        buildId: options.buildId,
        kind: options.kind,
        requestFingerprint,
      },
      ...(existing ? { resumeCheckpoint: existing } : {}),
      onCheckpoint: persist,
    });
  } catch (error) {
    if (latestCheckpoint && latestCheckpoint.status !== "ready") {
      try {
        await persist({
          ...latestCheckpoint,
          status: "paused",
          updatedAt: Date.now(),
          lastError: options.signal.aborted
            ? "The build was stopped before its next phase passed validation."
            : "The current phase did not complete. Resume to continue from the last validated phase.",
        });
      } catch {
        throw new CircuitBuilderCheckpointUnavailableError();
      }
    }
    throw error;
  }
}

