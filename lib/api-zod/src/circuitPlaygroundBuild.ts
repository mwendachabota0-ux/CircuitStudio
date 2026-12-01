import * as zod from "zod";

export const PlaygroundCircuitBuildBody = zod.object({
  sessionId: zod.string().min(1).max(128).optional(),
  buildId: zod.string().uuid().optional(),
  description: zod.string().trim().min(1).max(30_000),
}).strict();

export const PlaygroundCircuitBuildResponseSchema = zod.object({
  reply: zod.string().max(30_000),
}).strict();
