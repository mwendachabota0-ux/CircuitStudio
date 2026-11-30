import type { CircuitTopology } from '@workspace/api-client-react';

export type BuilderSessionValidation = {
  errors: string[];
  warnings: string[];
  topologyErrors?: string[];
  topologyWarnings?: string[];
};

export type BuilderSessionProposal<TSpec> = {
  summary: string;
  spec: TSpec;
  topology?: CircuitTopology;
};

export type BuilderSessionState<TSpec> = {
  version: 1;
  proposal?: BuilderSessionProposal<TSpec>;
  proposalValidation?: BuilderSessionValidation;
  composerDraft: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function normalizeStringList(
  value: unknown,
  maxItems: number,
  maxLength: number,
): string[] | null {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) return null;
  return value.slice(0, maxItems).map((item) => item.slice(0, maxLength));
}

function normalizeValidation(value: unknown): BuilderSessionValidation | undefined {
  if (!isRecord(value)) return undefined;
  const errors = normalizeStringList(value.errors, 40, 3000);
  const warnings = normalizeStringList(value.warnings, 40, 3000);
  if (!errors || !warnings) return undefined;
  const topologyErrors = value.topologyErrors === undefined
    ? undefined
    : normalizeStringList(value.topologyErrors, 40, 3000);
  const topologyWarnings = value.topologyWarnings === undefined
    ? undefined
    : normalizeStringList(value.topologyWarnings, 40, 3000);
  if (topologyErrors === null || topologyWarnings === null) return undefined;
  return {
    errors,
    warnings,
    ...(topologyErrors ? { topologyErrors } : {}),
    ...(topologyWarnings ? { topologyWarnings } : {}),
  };
}

export function createEmptyBuilderSessionState<TSpec>(): BuilderSessionState<TSpec> {
  return { version: 1, composerDraft: '' };
}

export function normalizeBuilderSessionState<TSpec>(
  value: unknown,
  isCircuitSpec: (value: unknown) => value is TSpec,
): BuilderSessionState<TSpec> {
  if (!isRecord(value) || value.version !== 1) {
    return createEmptyBuilderSessionState<TSpec>();
  }

  const proposal = isRecord(value.proposal) &&
    typeof value.proposal.summary === 'string' &&
    value.proposal.summary.length <= 500 &&
    isCircuitSpec(value.proposal.spec)
    ? {
        summary: value.proposal.summary,
        spec: value.proposal.spec,
        ...(isRecord(value.proposal.topology) &&
            Array.isArray(value.proposal.topology.nets) &&
            Array.isArray(value.proposal.topology.unconnectedPins)
          ? { topology: value.proposal.topology as unknown as CircuitTopology }
          : {}),
      }
    : undefined;
  const proposalValidation = normalizeValidation(value.proposalValidation);
  const composerDraft = typeof value.composerDraft === 'string'
    ? value.composerDraft.slice(0, 10000)
    : '';

  // This also migrates older saved sessions: only their staged proposal,
  // validation, and user-edited composer text remain active.
  return {
    version: 1,
    ...(proposal ? { proposal } : {}),
    ...(proposalValidation ? { proposalValidation } : {}),
    composerDraft,
  };
}

export function updateBuilderSessionState<TSpec>(
  current: BuilderSessionState<TSpec>,
  patch: Partial<BuilderSessionState<TSpec>>,
): BuilderSessionState<TSpec> {
  const next = { ...current } as BuilderSessionState<TSpec> & Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete next[key];
    } else {
      next[key] = value;
    }
  }
  return next;
}

export function discardStagedBuilderProposal<TSpec>(
  state: BuilderSessionState<TSpec>,
): BuilderSessionState<TSpec> {
  return updateBuilderSessionState(state, {
    proposal: undefined,
    proposalValidation: undefined,
  });
}

export function clearAppliedBuilderProposal<TSpec>(
  state: BuilderSessionState<TSpec>,
): BuilderSessionState<TSpec> {
  return {
    ...createEmptyBuilderSessionState<TSpec>(),
    composerDraft: state.composerDraft,
  };
}

export function getBuilderHistoryStorageKey(userId: string): string {
  return `circuit-studio-builder-chat-v1:${encodeURIComponent(userId)}`;
}

export function getNextBuilderHistoryTimestamp(
  previousUpdatedAt: number | undefined,
  now = Date.now(),
): number {
  return Math.max(now, previousUpdatedAt === undefined ? 0 : previousUpdatedAt + 1);
}
