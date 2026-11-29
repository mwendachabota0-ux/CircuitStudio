import * as zod from "zod";

export const PlaygroundCircuitBuildBody = zod.object({
  description: zod.string().trim().min(1).max(30_000),
}).strict();

export const PlaygroundCircuitBuildResponse = zod.object({
  reply: zod.string().max(30_000),
}).strict();
