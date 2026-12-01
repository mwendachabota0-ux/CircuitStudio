import * as zod from "zod";
export declare const CircuitBuilderBuildCheckpointSchema: zod.ZodObject<{
    buildId: zod.ZodString;
    kind: zod.ZodEnum<["build-chat", "playground"]>;
    status: zod.ZodEnum<["running", "paused", "ready"]>;
    plan: zod.ZodObject<{
        summary: zod.ZodString;
        requirements: zod.ZodArray<zod.ZodObject<{
            id: zod.ZodString;
            text: zod.ZodString;
        }, "strict", zod.ZodTypeAny, {
            id: string;
            text: string;
        }, {
            id: string;
            text: string;
        }>, "many">;
        steps: zod.ZodArray<zod.ZodObject<{
            title: zod.ZodString;
            task: zod.ZodString;
            requirementIds: zod.ZodArray<zod.ZodString, "many">;
        }, "strict", zod.ZodTypeAny, {
            title: string;
            task: string;
            requirementIds: string[];
        }, {
            title: string;
            task: string;
            requirementIds: string[];
        }>, "many">;
    }, "strict", zod.ZodTypeAny, {
        summary: string;
        requirements: {
            id: string;
            text: string;
        }[];
        steps: {
            title: string;
            task: string;
            requirementIds: string[];
        }[];
    }, {
        summary: string;
        requirements: {
            id: string;
            text: string;
        }[];
        steps: {
            title: string;
            task: string;
            requirementIds: string[];
        }[];
    }>;
    nextStepIndex: zod.ZodNumber;
    updatedAt: zod.ZodNumber;
    lastError: zod.ZodOptional<zod.ZodString>;
}, "strict", zod.ZodTypeAny, {
    buildId: string;
    kind: "build-chat" | "playground";
    status: "running" | "paused" | "ready";
    plan: {
        summary: string;
        requirements: {
            id: string;
            text: string;
        }[];
        steps: {
            title: string;
            task: string;
            requirementIds: string[];
        }[];
    };
    nextStepIndex: number;
    updatedAt: number;
    lastError?: string | undefined;
}, {
    buildId: string;
    kind: "build-chat" | "playground";
    status: "running" | "paused" | "ready";
    plan: {
        summary: string;
        requirements: {
            id: string;
            text: string;
        }[];
        steps: {
            title: string;
            task: string;
            requirementIds: string[];
        }[];
    };
    nextStepIndex: number;
    updatedAt: number;
    lastError?: string | undefined;
}>;
export declare const CircuitBuilderBuildCheckpointResponseSchema: zod.ZodObject<{
    checkpoint: zod.ZodNullable<zod.ZodObject<{
        buildId: zod.ZodString;
        kind: zod.ZodEnum<["build-chat", "playground"]>;
        status: zod.ZodEnum<["running", "paused", "ready"]>;
        plan: zod.ZodObject<{
            summary: zod.ZodString;
            requirements: zod.ZodArray<zod.ZodObject<{
                id: zod.ZodString;
                text: zod.ZodString;
            }, "strict", zod.ZodTypeAny, {
                id: string;
                text: string;
            }, {
                id: string;
                text: string;
            }>, "many">;
            steps: zod.ZodArray<zod.ZodObject<{
                title: zod.ZodString;
                task: zod.ZodString;
                requirementIds: zod.ZodArray<zod.ZodString, "many">;
            }, "strict", zod.ZodTypeAny, {
                title: string;
                task: string;
                requirementIds: string[];
            }, {
                title: string;
                task: string;
                requirementIds: string[];
            }>, "many">;
        }, "strict", zod.ZodTypeAny, {
            summary: string;
            requirements: {
                id: string;
                text: string;
            }[];
            steps: {
                title: string;
                task: string;
                requirementIds: string[];
            }[];
        }, {
            summary: string;
            requirements: {
                id: string;
                text: string;
            }[];
            steps: {
                title: string;
                task: string;
                requirementIds: string[];
            }[];
        }>;
        nextStepIndex: zod.ZodNumber;
        updatedAt: zod.ZodNumber;
        lastError: zod.ZodOptional<zod.ZodString>;
    }, "strict", zod.ZodTypeAny, {
        buildId: string;
        kind: "build-chat" | "playground";
        status: "running" | "paused" | "ready";
        plan: {
            summary: string;
            requirements: {
                id: string;
                text: string;
            }[];
            steps: {
                title: string;
                task: string;
                requirementIds: string[];
            }[];
        };
        nextStepIndex: number;
        updatedAt: number;
        lastError?: string | undefined;
    }, {
        buildId: string;
        kind: "build-chat" | "playground";
        status: "running" | "paused" | "ready";
        plan: {
            summary: string;
            requirements: {
                id: string;
                text: string;
            }[];
            steps: {
                title: string;
                task: string;
                requirementIds: string[];
            }[];
        };
        nextStepIndex: number;
        updatedAt: number;
        lastError?: string | undefined;
    }>>;
}, "strict", zod.ZodTypeAny, {
    checkpoint: {
        buildId: string;
        kind: "build-chat" | "playground";
        status: "running" | "paused" | "ready";
        plan: {
            summary: string;
            requirements: {
                id: string;
                text: string;
            }[];
            steps: {
                title: string;
                task: string;
                requirementIds: string[];
            }[];
        };
        nextStepIndex: number;
        updatedAt: number;
        lastError?: string | undefined;
    } | null;
}, {
    checkpoint: {
        buildId: string;
        kind: "build-chat" | "playground";
        status: "running" | "paused" | "ready";
        plan: {
            summary: string;
            requirements: {
                id: string;
                text: string;
            }[];
            steps: {
                title: string;
                task: string;
                requirementIds: string[];
            }[];
        };
        nextStepIndex: number;
        updatedAt: number;
        lastError?: string | undefined;
    } | null;
}>;
//# sourceMappingURL=circuitBuilderBuildCheckpoint.d.ts.map