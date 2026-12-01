import * as zod from "zod";

const circuitBuildPlanRequirementSchema = zod.object({
  id: zod.string().min(2).max(32).regex(/^R[1-9][0-9]*$/),
  text: zod.string().min(1).max(700),
}).strict();

const circuitBuildPlanStepSchema = zod.object({
  title: zod.string().min(1).max(120),
  task: zod.string().min(1).max(1200),
  requirementIds: zod.array(
    zod.string().min(2).max(32).regex(/^R[1-9][0-9]*$/),
  ).min(1).max(24),
}).strict();

const circuitBuildPlanSchema = zod.object({
  summary: zod.string().min(1).max(2000),
  requirements: zod.array(circuitBuildPlanRequirementSchema).min(1).max(24),
  steps: zod.array(circuitBuildPlanStepSchema).min(1).max(40),
}).strict();

export const CircuitBuilderBuildCheckpointSchema = zod.object({
  buildId: zod.string().uuid(),
  kind: zod.enum(["build-chat", "playground"]),
  status: zod.enum(["running", "paused", "ready"]),
  plan: circuitBuildPlanSchema,
  nextStepIndex: zod.number().int().min(0).max(40),
  updatedAt: zod.number().int().min(0).max(8640000000000000),
  lastError: zod.string().max(1000).optional(),
}).strict();

export const CircuitBuilderBuildCheckpointResponseSchema = zod.object({
  checkpoint: CircuitBuilderBuildCheckpointSchema.nullable(),
}).strict();
