import {
  CircuitBuilderBuildCheckpointSchema,
  type CircuitBuilderBuildCheckpoint,
} from "@workspace/api-zod";
import { and, eq, sql } from "drizzle-orm";
import { circuitBuilderHistory, db } from "@workspace/db";

const STORED_CHECKPOINT_KEY = "_circuitBuildCheckpoint";

export type StoredCircuitBuilderBuildCheckpoint =
  CircuitBuilderBuildCheckpoint & {
    requestFingerprint: string;
    currentSpec: Record<string, unknown> | null;
  };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkpointFromSavedState(value: unknown): unknown {
  if (!isRecord(value)) return undefined;
  return value[STORED_CHECKPOINT_KEY];
}

export function parseStoredCircuitBuilderBuildCheckpoint(
  value: unknown,
): StoredCircuitBuilderBuildCheckpoint | null {
  if (!isRecord(value)) return null;
  const publicFields = CircuitBuilderBuildCheckpointSchema.safeParse({
    buildId: value.buildId,
    kind: value.kind,
    status: value.status,
    plan: value.plan,
    nextStepIndex: value.nextStepIndex,
    updatedAt: value.updatedAt,
    ...(typeof value.lastError === "string"
      ? { lastError: value.lastError.slice(0, 1000) }
      : {}),
  });
  if (
    !publicFields.success ||
    typeof value.requestFingerprint !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.requestFingerprint) ||
    (value.currentSpec !== null &&
      (!isRecord(value.currentSpec) || !Array.isArray(value.currentSpec.elements)))
  ) {
    return null;
  }

  return {
    ...publicFields.data,
    requestFingerprint: value.requestFingerprint,
    currentSpec: isRecord(value.currentSpec)
      ? value.currentSpec
      : null,
  };
}

export function toPublicCircuitBuilderBuildCheckpoint(
  checkpoint: StoredCircuitBuilderBuildCheckpoint | null,
): CircuitBuilderBuildCheckpoint | null {
  if (!checkpoint) return null;
  return {
    buildId: checkpoint.buildId,
    kind: checkpoint.kind,
    status: checkpoint.status,
    plan: checkpoint.plan,
    nextStepIndex: checkpoint.nextStepIndex,
    updatedAt: checkpoint.updatedAt,
    ...(checkpoint.lastError ? { lastError: checkpoint.lastError } : {}),
  };
}

export async function getOwnedCircuitBuilderBuildCheckpoint(
  userId: string,
  sessionId: string,
): Promise<StoredCircuitBuilderBuildCheckpoint | null> {
  const [record] = await db
    .select({ savedState: circuitBuilderHistory.savedState })
    .from(circuitBuilderHistory)
    .where(and(
      eq(circuitBuilderHistory.userId, userId),
      eq(circuitBuilderHistory.sessionId, sessionId),
    ))
    .limit(1);

  return parseStoredCircuitBuilderBuildCheckpoint(
    checkpointFromSavedState(record?.savedState),
  );
}

export async function saveOwnedCircuitBuilderBuildCheckpoint(
  userId: string,
  sessionId: string,
  checkpoint: StoredCircuitBuilderBuildCheckpoint,
  initialSession: {
    title: string;
    savedState: unknown;
    currentSpec: unknown;
    createdAt: Date;
  },
): Promise<void> {
  const serializedCheckpoint = JSON.stringify(checkpoint);
  await db
    .insert(circuitBuilderHistory)
    .values({
      userId,
      sessionId,
      title: initialSession.title.slice(0, 64),
      mode: "build",
      savedState: initialSession.savedState,
      currentSpec: initialSession.currentSpec,
      createdAt: initialSession.createdAt,
      updatedAt: initialSession.createdAt,
    })
    .onConflictDoNothing({
      target: [circuitBuilderHistory.userId, circuitBuilderHistory.sessionId],
    });

  const [updated] = await db
    .update(circuitBuilderHistory)
    .set({
      savedState: sql`jsonb_set(
        COALESCE(${circuitBuilderHistory.savedState}, '{}'::jsonb),
        '{${sql.raw(STORED_CHECKPOINT_KEY)}}',
        ${serializedCheckpoint}::jsonb,
        true
      )`,
    })
    .where(and(
      eq(circuitBuilderHistory.userId, userId),
      eq(circuitBuilderHistory.sessionId, sessionId),
    ))
    .returning({ sessionId: circuitBuilderHistory.sessionId });

  if (!updated) {
    throw new Error("The conversation must be saved before a build can be checkpointed.");
  }
}

export async function deleteOwnedCircuitBuilderBuildCheckpoint(
  userId: string,
  sessionId: string,
): Promise<void> {
  await db
    .update(circuitBuilderHistory)
    .set({
      savedState: sql`COALESCE(${circuitBuilderHistory.savedState}, '{}'::jsonb) - '${sql.raw(STORED_CHECKPOINT_KEY)}'`,
    })
    .where(and(
      eq(circuitBuilderHistory.userId, userId),
      eq(circuitBuilderHistory.sessionId, sessionId),
    ));
}

export function getStoredCheckpointFromSavedState(value: unknown): unknown {
  return checkpointFromSavedState(value);
}
