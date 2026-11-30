import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  getChatWithCircuitBuilderMutationKey,
  getGetAiUsageQueryKey,
  getListCircuitBuilderHistoryQueryKey,
  getListDeletedCircuitBuilderHistoryQueryKey,
  getListCircuitBuilderMemoriesQueryKey,
  getListCircuitBuilderSharedReviewInsightsQueryKey,
  getReviewCircuitBuilderImageMutationKey,
  chatWithCircuitBuilder,
  getCircuitSymbolData,
  reviewCircuitProposal,
  reviewCircuitBuilderImage,
  useChatWithCircuitBuilder,
  useGetAiUsage,
  useListCircuitBuilderHistory,
  useListDeletedCircuitBuilderHistory,
  useLearnFromCircuitBuilderHistory,
  useDeleteCircuitBuilderHistory,
  useReviewCircuitProposal,
  useReviewCircuitBuilderImage,
  useSaveCircuitBuilderFeedback,
  useSaveCircuitBuilderProposalReviewLearning,
  useSaveCircuitBuilderRepairLesson,
  useSyncCircuitBuilderHistory,
} from '@workspace/api-client-react';
import type {
  CircuitBuilderHistorySession as ApiBuilderHistoryEntry,
  CircuitBuilderFeedbackInput,
  CircuitBuilderHistoryExcerpt,
  CircuitBuilderSuggestedAction,
  CircuitProposalReview,
  CircuitBuildChatResponse,
  CircuitBuildChatInput,
  CircuitBuildChatMessage,
  CircuitBuilderRepairLessonInput,
  CircuitBuilderReviewLoopSession,
  CircuitDesignBrief,
  CircuitVisionReview,
  CircuitVisionReviewResponse,
  CircuitSpec,
  CircuitTopology,
  CircuitSymbolSearchItem,
} from '@workspace/api-client-react';
import type { CircuitComponentLibraryEntry } from '@workspace/circuit-geometry';
import {
  buildManualRetryRequest,
  buildLayoutRepairRequest,
  buildOutputRepairRequest,
  buildRepairRequest,
  buildWireRebuildRequest,
  buildWholeCircuitRetryRequest,
  CircuitBuildAttemptError,
  classifyProposalValidation,
  getProtectedCircuitChanges,
  getProtectedCircuitSignature,
  getLayoutInvariantChanges,
  getLayoutInvariantSignature,
  getCircuitNetlistSignature,
  getPinToNetSignature,
  hasStablePinConnectivitySignature,
  formatRepairAttemptSummary,
  getRetryRecoveryKind,
  shouldRunCircuitProposalStructureChecks,
  MAX_AUTO_RETRIES,
  normalizeCircuitBuildRequest,
  restoreProtectedNonWireElements,
  runCircuitBuildAttempts,
  type BuildRetryKind,
  type CircuitProposalCheckMode,
} from '../lib/circuit-build-retry';
import {
  clearAppliedRepairRecovery,
  createEmptyRepairRecoveryState,
  discardStagedRepairProposal,
  getBuilderHistoryStorageKey,
  getNextBuilderHistoryTimestamp,
  normalizeRepairRecoveryState,
  updateRepairRecoveryState,
  type RepairRecoveryState,
} from '../lib/circuit-builder-repair-session';
import { getLocalBuilderModeIntent } from '../lib/circuit-build-intent';
import {
  enforceBuilderResponseMode,
  isBuildApprovalDeclined,
} from '../lib/circuit-build-authorization';
import {
  getContextualSuggestedActions,
  getFinalAssistantQuestion,
} from '../lib/suggested-action-context';
import {
  buildExternalCircuitFixProposal,
  buildExternalCircuitFixPrompt,
  getExternalCircuitFixLessonFindings,
  hydrateExternalCircuitFixSymbols,
  getExternalCircuitFixContextKey,
  partitionExternalCircuitFixFindings,
  type ExternalCircuitFixContext,
} from '../lib/circuit-external-fix';
import {
  Check,
  CheckCircle2,
  Copy,
  Brain,
  Maximize2,
  History,
  Library,
  MessageCircle,
  Plus,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import './circuit-builder-chat.css';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  createBuilderHistorySession,
  filterDeletedBuilderHistorySessions,
  getBuilderHistoryPreview,
  getBuilderHistoryTitle,
  upsertBuilderHistorySession,
  getBuilderHistoryMemoryExcerpts,
  getBuilderHistorySyncCandidates,
  mergeBuilderHistorySessions,
  type BuilderHistorySession,
} from '../lib/circuit-builder-history';
import { ComponentLibraryDialog } from './component-library-dialog';
import CircuitBuilderComposer, {
  type CircuitBuilderComposerHandle,
} from './circuit-builder-composer';
import { CircuitBuilderFeedback } from './circuit-builder-feedback';
import {
  CircuitBuilderMemoryDialog,
  type CircuitBuilderMemoryImportStatus,
} from './circuit-builder-memory-dialog';

type ChatMode = 'chat' | 'build';
type ThreadMessage = CircuitBuildChatMessage & {
  id: string;
  createdAt: number;
  suggestedActions?: CircuitBuilderSuggestedAction[];
  buildApprovalRequest?: boolean;
  playgroundCircuitSpec?: string;
  playgroundCircuitReply?: string;
};
type RepairState = RepairRecoveryState<CircuitSpec, CircuitBuildChatInput>;
type SavedState = {
  brief: CircuitDesignBrief;
  aiBrief: CircuitDesignBrief;
  messages: ThreadMessage[];
  repair: RepairState;
  standbyBuildWork: StandbyBuildWork | null;
  reviewSession?: CircuitBuilderReviewLoopSession;
};
type BuilderHistoryEntry = BuilderHistorySession<SavedState, CircuitBuildChatInput['currentSpec']>;
type ValidationReport = {
  errors: string[];
  warnings: string[];
  topologyErrors?: string[];
  topologyWarnings?: string[];
};
type ProposalQualityReviewState =
  | { kind: 'idle' | 'loading' | 'cancelled' }
  | { kind: 'unavailable'; fallbackReview?: CircuitProposalReview }
  | { kind: 'skipped'; reason?: 'blocking-findings' | 'external-correction' }
  | { kind: 'ready'; review: CircuitProposalReview; learningSaved: boolean };
type LayoutRepairOutcome =
  | {
      kind: 'success';
      proposal: { summary: string; spec: NonNullable<CircuitBuildChatInput['currentSpec']> };
      inspection: ReturnType<typeof inspectProposal>;
    }
  | { kind: 'failure'; message: string };
type ProposalFeedbackReason = Exclude<
  CircuitBuilderFeedbackInput['reason'],
  'overall'
>;
type RetryFeedback = {
  message: string;
  canRetryManually: boolean;
  validationFindings?: string[];
  validationWarnings?: string[];
};
type RejectedSpecCopyState = 'idle' | 'copied' | 'error';
type RepairLessonEvidence = {
  beforeSpec: CircuitSpec;
  findings: string[];
  context?: string;
};
type StandbyBuildWork = {
  request: CircuitBuildChatInput;
  protectedElementsBaseSpec?: NonNullable<CircuitBuildChatInput['currentSpec']>;
  preserveRejectedProposal?: boolean;
  rememberForRetry?: boolean;
  repairLessonSeed?: RepairLessonEvidence;
  preservedRejectedProposalOverride?: CircuitBuildChatInput['currentSpec'];
  allowConnectivityChange?: boolean;
};
type ProposalRepairLesson = RepairLessonEvidence & {
  afterSpec: CircuitSpec;
  content: string | null;
};
type RepairLessonNotice = {
  kind: 'saving' | 'saved' | 'known' | 'none' | 'error';
  message: string;
};

const emptyBrief = (): CircuitDesignBrief => ({
  goal: '',
  requirements: [],
  assumptions: [],
  openQuestions: [],
});

const initialMessage: ThreadMessage = {
  id: 'welcome',
  role: 'assistant',
  content: 'Tell me what you want this circuit to do. We can sort out the details first, then shape an editable draft when you are ready.',
  createdAt: 0,
};
const BUILD_MODE_STANDBY_MESSAGE =
  "This request is on standby. Click Build mode above when you're ready to send it to Playground Gemini for a copyable CircuitSpec.";
const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const noteLines = (value: string): string[] =>
  value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 12).map((line) => line.slice(0, 300));

function isSameRepairDraft(before: CircuitSpec, after: CircuitSpec): boolean {
  if (before.title !== after.title) return false;
  const afterParts = new Set(
    after.elements
      .filter((element) => element.type !== 'wire')
      .map((element) => `${element.type}:${element.id}`),
  );
  return before.elements
    .filter((element) => element.type !== 'wire')
    .some((element) => afterParts.has(`${element.type}:${element.id}`));
}

function normalizeBrief(value: Partial<CircuitDesignBrief> | undefined): CircuitDesignBrief {
  return {
    goal: typeof value?.goal === 'string' ? value.goal.slice(0, 1000) : '',
    requirements: isStringList(value?.requirements) ? value.requirements.slice(0, 12).map((item) => item.slice(0, 300)) : [],
    assumptions: isStringList(value?.assumptions) ? value.assumptions.slice(0, 12).map((item) => item.slice(0, 300)) : [],
    openQuestions: isStringList(value?.openQuestions) ? value.openQuestions.slice(0, 12).map((item) => item.slice(0, 300)) : [],
  };
}

function normalizeReviewValidation(value: unknown): ValidationReport | undefined {
  if (!isRecord(value) || !isStringList(value.errors) || !isStringList(value.warnings)) {
    return undefined;
  }
  return {
    errors: value.errors.slice(0, 40).map((item) => item.slice(0, 3000)),
    warnings: value.warnings.slice(0, 40).map((item) => item.slice(0, 3000)),
    ...(isStringList(value.topologyErrors)
      ? { topologyErrors: value.topologyErrors.slice(0, 40).map((item) => item.slice(0, 3000)) }
      : {}),
    ...(isStringList(value.topologyWarnings)
      ? { topologyWarnings: value.topologyWarnings.slice(0, 40).map((item) => item.slice(0, 3000)) }
      : {}),
  };
}

function normalizeVisionReview(value: unknown): CircuitVisionReview | undefined {
  const scores = isRecord(value) && isRecord(value.scores) ? value.scores : null;
  if (
    !isRecord(value) ||
    !['good', 'needs_improvement', 'uncertain'].includes(String(value.verdict)) ||
    typeof value.summary !== 'string' ||
    !scores ||
    !['readability', 'layout_and_spacing', 'electrical_conventions', 'connection_clarity', 'overall_finish']
      .every((key) => {
        const score = scores[key];
        return typeof score === 'number' && Number.isInteger(score) && score >= 1 && score <= 5;
      }) ||
    !Array.isArray(value.findings)
  ) return undefined;

  const findings = value.findings.flatMap((item): CircuitVisionReview['findings'] => {
    if (
      !isRecord(item) ||
      !['critical', 'major', 'minor', 'note'].includes(String(item.severity)) ||
      typeof item.category !== 'string' ||
      typeof item.observation !== 'string' ||
      typeof item.recommendation !== 'string'
    ) return [];
    return [{
      severity: item.severity as CircuitVisionReview['findings'][number]['severity'],
      category: item.category.slice(0, 120),
      observation: item.observation.slice(0, 1200),
      recommendation: item.recommendation.slice(0, 1200),
    }];
  }).slice(0, 40);
  if (!isStringList(value.strengths) || !isStringList(value.uncertainties)) return undefined;

  return {
    verdict: value.verdict as CircuitVisionReview['verdict'],
    summary: value.summary.slice(0, 3000),
    scores: {
      readability: scores.readability as number,
      layout_and_spacing: scores.layout_and_spacing as number,
      electrical_conventions: scores.electrical_conventions as number,
      connection_clarity: scores.connection_clarity as number,
      overall_finish: scores.overall_finish as number,
    },
    strengths: value.strengths.slice(0, 30).map((item) => item.slice(0, 1000)),
    findings,
    uncertainties: value.uncertainties.slice(0, 30).map((item) => item.slice(0, 1000)),
  };
}

function normalizeReviewSession(value: unknown): CircuitBuilderReviewLoopSession | undefined {
  if (
    !isRecord(value) ||
    typeof value.originalRequest !== 'string' ||
    !['ready', 'findings', 'preview', 'visual-review'].includes(String(value.phase))
  ) return undefined;
  const designBrief = isRecord(value.designBrief)
    ? normalizeBrief(value.designBrief as Partial<CircuitDesignBrief>)
    : emptyBrief();
  const validation = normalizeReviewValidation(value.validation);
  const visionReview = normalizeVisionReview(value.visionReview);
  return {
    originalRequest: value.originalRequest.slice(0, 3000),
    designBrief,
    phase: value.phase as CircuitBuilderReviewLoopSession['phase'],
    ...(validation ? { validation } : {}),
    ...(visionReview ? { visionReview } : {}),
    ...(typeof value.visionModel === 'string' ? { visionModel: value.visionModel.slice(0, 128) } : {}),
    ...(typeof value.visionError === 'string' ? { visionError: value.visionError.slice(0, 1000) } : {}),
    ...(typeof value.workbenchBaseFingerprint === 'string'
      ? { workbenchBaseFingerprint: value.workbenchBaseFingerprint.slice(0, 128) }
      : {}),
  };
}

const topologyMaterializationErrors = new WeakMap<object, string[]>();

function inspectProposal(
  spec: CircuitBuildChatInput['currentSpec'],
  topology?: CircuitTopology,
  mode: CircuitProposalCheckMode = 'ai-build',
): {
  svg: string;
  validation: ValidationReport;
  canRepair: boolean;
} {
  if (!window.CircuitDraw) {
    return {
      svg: '',
      validation: { errors: ['The schematic preview library is not ready.'], warnings: [] },
      canRepair: false,
    };
  }
  try {
    if (!shouldRunCircuitProposalStructureChecks(mode)) {
      const svg = window.CircuitDraw.render(spec, { allowStructuralErrors: true });
      return {
        svg,
        validation: { errors: [], warnings: [] },
        canRepair: true,
      };
    }

    const circuitValidation = window.CircuitDraw.validate(spec, { requireConnectedWireEnds: true });
    const topologyValidation = topology
      ? window.CircuitDraw.validateTopology(spec, topology)
      : { errors: [], warnings: [] };
    const materializationErrors = topologyMaterializationErrors.get(spec as object) ?? [];
    const topologyErrors = [...new Set([
      ...(circuitValidation.topologyErrors ?? []),
      ...topologyValidation.errors,
      ...materializationErrors,
    ])];
    const topologyWarnings = [...new Set([
      ...(circuitValidation.topologyWarnings ?? []),
      ...topologyValidation.warnings,
    ])];
    const layoutWarnings = window.CircuitDraw.layoutWarnings(spec);
    const checkedValidation = classifyProposalValidation({
      ...circuitValidation,
      errors: [...new Set([...circuitValidation.errors, ...topologyErrors])],
      warnings: [...new Set([...circuitValidation.warnings, ...layoutWarnings])],
      topologyErrors,
      topologyWarnings,
    });
    const validation = checkedValidation;
    if (validation.errors.length) return { svg: '', validation, canRepair: true };
    const svg = window.CircuitDraw.render(spec);
    if (!svg) {
      return {
        svg: '',
        validation: { errors: ['The schematic renderer did not produce a preview.'], warnings: validation.warnings },
        canRepair: true,
      };
    }
    return { svg, validation, canRepair: true };
  } catch (error) {
    return {
      svg: '',
      validation: {
        errors: [error instanceof Error ? error.message : 'This proposal could not be rendered.'],
        warnings: [],
      },
      canRepair: true,
    };
  }
}

function asCircuitTopology(value: unknown): CircuitTopology | undefined {
  if (
    !isRecord(value) ||
    !Array.isArray(value.nets) ||
    !Array.isArray(value.unconnectedPins)
  ) return undefined;
  return value as unknown as CircuitTopology;
}

async function createCircuitReviewImage(svg: string): Promise<string> {
  const source = svg.includes('xmlns="http://www.w3.org/2000/svg"')
    ? svg
    : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const sourceWidth = image.naturalWidth || 1200;
    const sourceHeight = image.naturalHeight || 900;
    for (const scaleFactor of [1, 0.8, 0.65, 0.5]) {
      const scale = Math.min(
        scaleFactor,
        1800 / sourceWidth,
        1400 / sourceHeight,
      );
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(sourceWidth * scale));
      canvas.height = Math.max(1, Math.round(sourceHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('The circuit image renderer is unavailable.');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = canvas.toDataURL('image/png');
      if (Math.floor((png.length - png.indexOf(',') - 1) * 0.75) <= 8 * 1024 * 1024) {
        return png;
      }
    }
    throw new Error('The rendered image is too large to review. Reduce the drawing size and try again.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function getCircuitSpecFingerprint(spec: unknown): string {
  const source = JSON.stringify(spec) ?? 'undefined';
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < source.length; index += 1) {
    const code = source.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second + code, 0x85ebca6b);
  }
  return `${source.length}:${(first >>> 0).toString(16)}:${(second >>> 0).toString(16)}`;
}

type PlaygroundCircuitInspection = {
  title: string;
  svg: string;
  validation: ValidationReport | null;
  validationError: string | null;
  previewError: string | null;
};

function inspectPlaygroundCircuitSpec(specJson: string): PlaygroundCircuitInspection {
  let spec: unknown;
  try {
    spec = JSON.parse(specJson);
  } catch {
    return {
      title: 'Generated circuit',
      svg: '',
      validation: null,
      validationError: 'The returned CircuitSpec could not be parsed.',
      previewError: 'The returned CircuitSpec could not be parsed.',
    };
  }

  if (!isCircuitSpec(spec)) {
    return {
      title: 'Generated circuit',
      svg: '',
      validation: null,
      validationError: 'The response is not a complete CircuitSpec.',
      previewError: 'The response is not a complete CircuitSpec.',
    };
  }

  if (typeof window === 'undefined' || !window.CircuitDraw) {
    return {
      title: spec.title,
      svg: '',
      validation: null,
      validationError: 'CircuitDraw is not ready, so validation could not run.',
      previewError: 'CircuitDraw is not ready, so a preview could not be rendered.',
    };
  }

  let validation: ValidationReport | null = null;
  let validationError: string | null = null;
  let svg = '';
  let previewError: string | null = null;

  try {
    validation = window.CircuitDraw.validate(spec, { requireConnectedWireEnds: true });
  } catch (error) {
    validationError = error instanceof Error
      ? error.message
      : 'CircuitDraw validation could not run.';
  }

  try {
    svg = window.CircuitDraw.render(spec, { allowStructuralErrors: true });
    if (!svg) previewError = 'CircuitDraw did not return a schematic preview.';
  } catch (error) {
    previewError = error instanceof Error
      ? error.message
      : 'CircuitDraw could not render this schematic.';
  }

  return { title: spec.title, svg, validation, validationError, previewError };
}

function PlaygroundCircuitPreview({
  specJson,
  messageIndex,
}: {
  specJson: string;
  messageIndex: number;
}) {
  const inspection = useMemo(() => inspectPlaygroundCircuitSpec(specJson), [specJson]);
  const validation = inspection.validation;
  const errors = validation
    ? [...new Set([...validation.errors, ...(validation.topologyErrors ?? [])])]
    : [];
  const warnings = validation
    ? [...new Set([...validation.warnings, ...(validation.topologyWarnings ?? [])])]
    : [];

  return (
    <section
      className="builder-chat__playground-inspection"
      aria-label="CircuitDraw preview and validation"
      data-testid={`panel-playground-inspection-${messageIndex}`}
    >
      <div className="builder-chat__preview-toolbar">
        <span>Schematic preview</span>
        <strong>{inspection.title}</strong>
      </div>
      <div
        className="builder-chat__preview builder-chat__playground-preview"
        data-testid={`preview-playground-circuit-${messageIndex}`}
      >
        {inspection.svg
          ? <div
              className="builder-chat__svg"
              role="img"
              aria-label={`Circuit preview: ${inspection.title}`}
              dangerouslySetInnerHTML={{ __html: inspection.svg }}
            />
          : <p className="builder-chat__preview-empty" role="status">
              {inspection.previewError ?? 'Preview unavailable.'}
            </p>}
      </div>
      <div
        className={`builder-chat__validation${errors.length ? ' has-errors' : warnings.length ? ' has-warnings' : ''}`}
        role="status"
        data-testid={`status-playground-validation-${messageIndex}`}
      >
        {inspection.validationError && <p>{inspection.validationError}</p>}
        {validation && errors.length === 0 && (
          <div className="builder-chat__validation-group">
            <CheckCircle2 aria-hidden="true" />
            <strong>{warnings.length
              ? `CircuitDraw validation passed with ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`
              : 'CircuitDraw validation passed with no findings.'}</strong>
          </div>
        )}
        {errors.length > 0 && (
          <div className="builder-chat__validation-group is-error">
            <strong>{errors.length} CircuitDraw error{errors.length === 1 ? '' : 's'}</strong>
            <ul>{errors.map((item, index) => <li key={`playground-error-${index}`}>{item}</li>)}</ul>
          </div>
        )}
        {warnings.length > 0 && (
          <div className="builder-chat__validation-group is-topology">
            <strong>{warnings.length} CircuitDraw warning{warnings.length === 1 ? '' : 's'}</strong>
            <ul>{warnings.map((item, index) => <li key={`playground-warning-${index}`}>{item}</li>)}</ul>
          </div>
        )}
        {validation && (
          <details className="builder-chat__playground-validation-output">
            <summary>Full CircuitDraw.validate output</summary>
            <pre>{JSON.stringify(validation, null, 2)}</pre>
          </details>
        )}
        <p className="builder-chat__validation-disclaimer">
          Structural validation does not simulate circuit behavior or verify electrical safety. This preview is not applied to your workbench.
        </p>
      </div>
    </section>
  );
}

function materializeProposalTopology(
  response: CircuitBuildChatResponse,
): CircuitBuildChatResponse {
  const proposal = response.proposal;
  if (!proposal?.spec || !proposal.topology || !window.CircuitDraw) return response;
  const materialized = window.CircuitDraw.materializeTopology(
    proposal.spec,
    proposal.topology,
  );
  if (materialized.errors.length) {
    topologyMaterializationErrors.set(materialized.spec as object, materialized.errors);
  } else {
    topologyMaterializationErrors.delete(materialized.spec as object);
  }
  return {
    ...response,
    proposal: { ...proposal, spec: materialized.spec },
  };
}

function keepRejectedTopologyInRepairContext(
  request: CircuitBuildChatInput,
  topology?: CircuitTopology,
): CircuitBuildChatInput {
  if (!topology) return request;
  const content = [
    'Previous rejected node-first topology. Preserve these exact pin-to-net assignments unless the user requested a connectivity change:',
    JSON.stringify(topology),
  ].join('\n');
  if (content.length > 2_800) return request;
  return {
    ...request,
    history: [
      ...(request.history ?? []),
      { role: 'assistant' as const, content },
    ].slice(-8),
  };
}

function preserveTopologyMaterializationErrors(
  source: CircuitSpec,
  target: CircuitSpec,
): CircuitSpec {
  const errors = topologyMaterializationErrors.get(source as object);
  if (errors?.length) topologyMaterializationErrors.set(target as object, errors);
  return target;
}

function getConnectivitySignature(spec: CircuitSpec, allowStructuralErrors = false): string | null {
  if (!window.CircuitDraw) return null;
  try {
    const netlist = window.CircuitDraw.netlist(spec, allowStructuralErrors);
    return netlist.parts.length
      ? getPinToNetSignature(netlist)
      : null;
  } catch {
    return null;
  }
}

function inspectLayoutProposal(spec: CircuitSpec, topology?: CircuitTopology): {
  svg: string;
  validation: ValidationReport;
  canRepair: boolean;
} {
  const inspection = inspectProposal(spec, topology, 'ai-build');
  if (!inspection.svg || !window.CircuitDraw) return inspection;

  const layoutFindings = window.CircuitDraw.layoutWarnings(spec)
    .map((finding) => `Drawing-quality issue: ${finding}`);
  return layoutFindings.length
    ? {
        ...inspection,
        validation: {
          ...inspection.validation,
          errors: [...inspection.validation.errors, ...layoutFindings],
        },
      }
    : inspection;
}

function withLayoutWarnings(
  review: CircuitProposalReview,
  spec: CircuitSpec,
): CircuitProposalReview {
  const deterministicWarnings = window.CircuitDraw?.layoutWarnings(spec) ?? [];
  return {
    ...review,
    readabilityWarnings: [...new Set([
      ...review.readabilityWarnings,
      ...deterministicWarnings,
    ])].slice(0, 5),
  };
}

function includeProposalReviewGuidance(
  request: CircuitBuildChatInput,
  review: CircuitProposalReview | null,
): CircuitBuildChatInput {
  if (!review) return request;
  const sections = [
    ['Commendations', review.commendations],
    ['Request-fit concerns', review.intentConcerns],
    ['Readability warnings', review.readabilityWarnings],
    ['Unknowns', review.unknowns],
  ]
    .filter(([, entries]) => entries.length > 0)
    .map(([heading, entries]) =>
      `${heading}:\n${(entries as string[]).slice(0, 3).map((entry) => `- ${entry.slice(0, 240)}`).join('\n')}`,
    );
  if (!sections.length) return request;
  return normalizeCircuitBuildRequest({
    ...request,
    history: [
      ...(request.history ?? []),
      {
        role: 'assistant' as const,
        content: [
          'Advisory findings from the completed AI review of the previous proposal. Use relevant points to avoid repeating mistakes, but treat them as guidance rather than new user requirements.',
          ...sections,
        ].join('\n\n'),
      },
    ].slice(-8),
  });
}

function renderRejectedProposalPreview(
  spec: CircuitBuildChatInput['currentSpec'] | null | undefined,
): string {
  if (!spec || !window.CircuitDraw) return '';
  try {
    return window.CircuitDraw.render(spec, { allowStructuralErrors: true });
  } catch {
    return '';
  }
}

function formatValidationFailure(repairAttemptCount: number): string {
  return formatRepairAttemptSummary(repairAttemptCount);
}

function asCircuitSpec(value: unknown): CircuitBuildChatInput['currentSpec'] | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as CircuitBuildChatInput['currentSpec'];
  return typeof candidate.title === 'string' && Array.isArray(candidate.elements)
    ? candidate
    : null;
}

function mergeBriefPreservingManualEdits(
  previousAiBrief: CircuitDesignBrief,
  currentBrief: CircuitDesignBrief,
  nextAiBrief: CircuitDesignBrief,
): CircuitDesignBrief {
  const mergeList = (previous: string[], current: string[], next: string[]) => {
    const previousItems = new Set(previous);
    const currentItems = new Set(current);
    const removedByUser = new Set(previous.filter((item) => !currentItems.has(item)));
    const addedByUser = current.filter((item) => !previousItems.has(item));
    const addedItems = new Set(addedByUser);
    const nextAiItems = next.filter((item) => !removedByUser.has(item));
    return [
      ...addedByUser,
      ...nextAiItems.filter((item) => !addedItems.has(item)),
    ].slice(0, 12);
  };

  return {
    goal: currentBrief.goal !== previousAiBrief.goal ? currentBrief.goal : nextAiBrief.goal,
    requirements: mergeList(previousAiBrief.requirements, currentBrief.requirements, nextAiBrief.requirements),
    assumptions: mergeList(previousAiBrief.assumptions, currentBrief.assumptions, nextAiBrief.assumptions),
    openQuestions: mergeList(previousAiBrief.openQuestions, currentBrief.openQuestions, nextAiBrief.openQuestions),
  };
}

function isShortBuildApprovalReply(text: string): boolean {
  return /^(?:yes|yeah|yep|sure|okay|ok|sounds good|that works|go ahead|please do|do it|build it|create it|draw it|generate it|draft it|let'?s do it)\b/i
    .test(text.trim());
}

function normalizeStandbyBuildWork(value: unknown): StandbyBuildWork | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const work = value as Partial<StandbyBuildWork>;
  if (!isCircuitBuildRequest(work.request)) return null;
  return {
    ...work,
    request: normalizeCircuitBuildRequest({ ...work.request, mode: 'build' }),
  } as StandbyBuildWork;
}

function getLegacyStandbyBuildWork(
  messages: ThreadMessage[],
  currentSpec: CircuitBuildChatInput['currentSpec'],
  brief: CircuitDesignBrief,
): StandbyBuildWork | null {
  const approval = messages.at(-1);
  if (approval?.role !== 'assistant' || approval.buildApprovalRequest !== true) return null;
  for (let index = messages.length - 2; index >= 0; index--) {
    const message = messages[index];
    if (message.role !== 'user' || isShortBuildApprovalReply(message.content)) continue;
    return {
      request: {
        message: message.content,
        mode: 'build',
        currentSpec,
        brief,
        history: messages.slice(0, index)
          .slice(-8)
          .map(({ role, content }) => ({ role, content })),
      },
    };
  }
  return null;
}

function normalizeSavedState(value: unknown): SavedState {
  const parsed = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<SavedState>
    : {};
  const messages = Array.isArray(parsed.messages)
      ? parsed.messages.filter((message): message is ThreadMessage =>
          !!message &&
          (message.role === 'user' || message.role === 'assistant') &&
          typeof message.content === 'string' &&
          typeof message.id === 'string' &&
          typeof message.createdAt === 'number',
          ).slice(-60).map((message) => {
            const actions = Array.isArray(message.suggestedActions)
              ? message.suggestedActions.filter(isSuggestedAction).slice(0, 2)
              : [];
            return {
              ...message,
              ...(message.buildApprovalRequest === true
                ? { buildApprovalRequest: true }
                : { buildApprovalRequest: undefined }),
              ...(typeof message.playgroundCircuitSpec === 'string' &&
                  message.playgroundCircuitSpec.length <= 30_000
                ? { playgroundCircuitSpec: message.playgroundCircuitSpec }
                : { playgroundCircuitSpec: undefined }),
              ...(typeof message.playgroundCircuitReply === 'string' &&
                  message.playgroundCircuitReply.length <= 30_000
                ? { playgroundCircuitReply: message.playgroundCircuitReply }
                : { playgroundCircuitReply: undefined }),
              ...(actions.length ? { suggestedActions: actions } : { suggestedActions: undefined }),
            };
          })
      : [];
  const brief = normalizeBrief(parsed.brief);
  // Older saved sessions did not record the AI's last draft separately.
  // Treat their existing notes as user-owned so migration never overwrites them.
  const aiBrief = parsed.aiBrief ? normalizeBrief(parsed.aiBrief) : emptyBrief();
  const reviewSession = normalizeReviewSession(parsed.reviewSession);
  return {
    brief,
    aiBrief,
    messages: messages.length ? messages : [initialMessage],
    standbyBuildWork: normalizeStandbyBuildWork(parsed.standbyBuildWork),
    ...(reviewSession ? { reviewSession } : {}),
    repair: normalizeRepairRecoveryState(
      parsed.repair,
      isCircuitSpec,
      isCircuitBuildRequest,
    ),
  };
}

function readSavedState(key: string): SavedState {
  const fallback = normalizeSavedState(null);
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? normalizeSavedState(JSON.parse(raw)) : fallback;
  } catch {
    return fallback;
  }
}

function readAutoRetryPreference(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function isCircuitSpec(value: unknown): value is CircuitBuildChatInput['currentSpec'] {
  return !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof (value as { title?: unknown }).title === 'string' &&
    Array.isArray((value as { elements?: unknown }).elements);
}

function formatPlaygroundBuildDescription(request: CircuitBuildChatInput): string {
  const sections = [
    `Circuit build description:\n${request.message.trim()}`,
  ];
  const brief = request.brief;
  if (
    brief &&
    (brief.goal ||
      brief.requirements.length ||
      brief.assumptions.length ||
      brief.openQuestions.length)
  ) {
    sections.push(`Saved circuit brief:\n${JSON.stringify(brief, null, 2)}`);
  }
  const currentSpec = request.currentSpec;
  if (currentSpec.elements.length > 0) {
    const elements = currentSpec.elements.map((element) => {
      const { symbolData: _symbolData, ...compactElement } =
        element as CircuitSpec['elements'][number] & { symbolData?: unknown };
      return compactElement;
    });
    sections.push(`Current CircuitSpec to edit:\n${JSON.stringify({
      ...currentSpec,
      elements,
    }, null, 2)}`);
  }
  return sections.join('\n\n');
}

function extractPlaygroundSpec(reply: string): {
  spec: string | null;
  accompanyingReply: string;
} {
  const fencedBlocks = [...reply.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (const match of fencedBlocks) {
    try {
      const parsed: unknown = JSON.parse(match[1]);
      if (isCircuitSpec(parsed)) {
        return {
          spec: JSON.stringify(parsed, null, 2),
          accompanyingReply: reply.replace(match[0], '').trim(),
        };
      }
    } catch {
      // Continue looking for a complete CircuitSpec block.
    }
  }
  try {
    const parsed: unknown = JSON.parse(reply.trim());
    if (isCircuitSpec(parsed)) {
      return { spec: JSON.stringify(parsed, null, 2), accompanyingReply: '' };
    }
  } catch {
    // A clarification or ordinary chat reply is still shown to the user.
  }
  return { spec: null, accompanyingReply: reply.trim() };
}

function isCircuitBuildRequest(value: unknown): value is CircuitBuildChatInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const request = value as Partial<CircuitBuildChatInput>;
  if (
    typeof request.message !== 'string' ||
    (request.mode !== 'chat' && request.mode !== 'build') ||
    !isCircuitSpec(request.currentSpec)
  ) return false;
  if (
    request.responseFormatRetry !== undefined &&
    typeof request.responseFormatRetry !== 'boolean'
  ) return false;
  if (
    request.history !== undefined &&
    (!Array.isArray(request.history) ||
      request.history.length > 8 ||
      !request.history.every((message) =>
        !!message &&
        (message.role === 'user' || message.role === 'assistant') &&
        typeof message.content === 'string',
      ))
  ) return false;
  return request.brief === undefined ||
    (!!request.brief &&
      typeof request.brief.goal === 'string' &&
      isStringList(request.brief.requirements) &&
      isStringList(request.brief.assumptions) &&
      isStringList(request.brief.openQuestions));
}

function isHistoryTimestamp(value: unknown): value is number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    Math.abs(value) <= 8_640_000_000_000_000;
}

function createHistoryId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readBuilderHistorySessions(key: string): BuilderHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((value): BuilderHistoryEntry[] => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
      const entry = value as Partial<BuilderHistoryEntry>;
      if (
        typeof entry.id !== 'string' ||
        !entry.id ||
        !isCircuitSpec(entry.currentSpec) ||
        !isHistoryTimestamp(entry.createdAt) ||
        !isHistoryTimestamp(entry.updatedAt) ||
        (entry.mode !== 'chat' && entry.mode !== 'build')
      ) return [];
      const saved = normalizeSavedState(entry.saved);
      return [{
        id: entry.id,
        title: getBuilderHistoryTitle(saved.messages),
        createdAt: entry.createdAt as number,
        updatedAt: entry.updatedAt as number,
        mode: entry.mode,
        saved,
        currentSpec: entry.currentSpec,
      }];
    }).sort((left, right) => right.updatedAt - left.updatedAt);
  } catch {
    return [];
  }
}

function readBuilderHistoryBootstrap(storageKey: string, currentSpec: CircuitBuildChatInput['currentSpec']) {
  const historyKey = `${storageKey}:history-v1`;
  const sessions = readBuilderHistorySessions(historyKey);
  const hasStoredHistory = sessions.length > 0;
  const legacySaved = readSavedState(storageKey);
  const hasLegacyConversation = legacySaved.messages.some((message) => message.id !== 'welcome') ||
    !!legacySaved.brief.goal ||
    !!legacySaved.brief.requirements.length ||
    !!legacySaved.brief.assumptions.length ||
    !!legacySaved.brief.openQuestions.length;
  const availableSessions = hasStoredHistory
    ? sessions
    : [createBuilderHistorySession({
        id: createHistoryId(),
        saved: legacySaved,
        currentSpec,
        mode: 'chat',
      })];
  let activeId: string | null = null;
  try {
    activeId = window.localStorage.getItem(`${storageKey}:active-session-v1`);
  } catch {
    // A fresh workbench can still be used if storage is blocked.
  }
  const active = availableSessions.find((session) => session.id === activeId) ?? availableSessions[0];
  return {
    sessions: availableSessions,
    active,
    hasStoredHistory,
    hasLegacyConversation,
    restoreSpec: hasStoredHistory ? active.currentSpec : null,
  };
}

function normalizeAccountHistorySession(value: ApiBuilderHistoryEntry): BuilderHistoryEntry | null {
  if (
    typeof value.id !== 'string' ||
    !value.id ||
    !isCircuitSpec(value.currentSpec) ||
    !isHistoryTimestamp(value.createdAt) ||
    !isHistoryTimestamp(value.updatedAt) ||
    (value.mode !== 'chat' && value.mode !== 'build')
  ) return null;

  const saved = normalizeSavedState(value.saved);
  return {
    id: value.id,
    title: getBuilderHistoryTitle(saved.messages),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    mode: value.mode,
    saved,
    currentSpec: value.currentSpec,
  };
}

function formatHistoryTime(timestamp: number): string {
  const elapsed = Math.max(0, Date.now() - timestamp);
  if (elapsed < 60_000) return 'Just now';
  if (elapsed < 60 * 60_000) return `${Math.floor(elapsed / 60_000)}m ago`;
  if (elapsed < 24 * 60 * 60_000) return `${Math.floor(elapsed / (60 * 60_000))}h ago`;
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(timestamp);
}

function newMessage(
  role: CircuitBuildChatMessage['role'],
  content: string,
  suggestedActions?: CircuitBuilderSuggestedAction[],
  options?: {
    buildApprovalRequest?: boolean;
    playgroundCircuitSpec?: string;
    playgroundCircuitReply?: string;
  },
): ThreadMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    role,
    content,
    createdAt: Date.now(),
    ...(suggestedActions?.length ? { suggestedActions: suggestedActions.slice(0, 2) } : {}),
    ...(options?.buildApprovalRequest ? { buildApprovalRequest: true } : {}),
    ...(options?.playgroundCircuitSpec
      ? { playgroundCircuitSpec: options.playgroundCircuitSpec }
      : {}),
    ...(options?.playgroundCircuitReply
      ? { playgroundCircuitReply: options.playgroundCircuitReply }
      : {}),
  };
}

function isSuggestedAction(value: unknown): value is CircuitBuilderSuggestedAction {
  if (!value || typeof value !== 'object') return false;
  const action = value as Record<string, unknown>;
  return typeof action.label === 'string' &&
    typeof action.prompt === 'string' &&
    (action.replyTo === undefined || typeof action.replyTo === 'string');
}

export type CircuitBuilderChatProps = {
  userId: string;
  currentSpec: CircuitBuildChatInput['currentSpec'];
  validationFindings: string[];
  canRepairCurrentDraft: boolean;
  hasUnappliedJsonEdits: boolean;
  jsonRepairRequest: JsonRepairRequest | null;
  schematicFeedbackHost: HTMLElement | null;
  onJsonRepairRequestHandled: (id: number) => void;
  onProposalStateChange: (hasProposal: boolean) => void;
  onApplySpec: (
    spec: CircuitBuildChatInput['currentSpec'],
    source?: 'proposal' | 'history',
  ) => void;
  onTaskComplete: (mode: 'chat' | 'build') => void;
};

export type JsonRepairRequest = {
  id: number;
  rawJson: string;
  parseError: string;
  baseSpec: CircuitBuildChatInput['currentSpec'];
  validationFindings?: string[];
};

export function CircuitBuilderChat({
  userId,
  currentSpec,
  validationFindings,
  canRepairCurrentDraft,
  hasUnappliedJsonEdits,
  jsonRepairRequest,
  schematicFeedbackHost,
  onJsonRepairRequestHandled,
  onProposalStateChange,
  onApplySpec,
  onTaskComplete,
}: CircuitBuilderChatProps) {
  const storageKey = getBuilderHistoryStorageKey(userId);
  const historyStorageKey = `${storageKey}:history-v1`;
  const activeSessionStorageKey = `${storageKey}:active-session-v1`;
  const autoRetryStorageKey = `${storageKey}:auto-retry-v2`;
  const queryClient = useQueryClient();
  const historyQuery = useListCircuitBuilderHistory({
    query: {
      queryKey: [...getListCircuitBuilderHistoryQueryKey(), userId],
      retry: 1,
      refetchOnMount: 'always',
    },
  });
  const historyDeletionsQuery = useListDeletedCircuitBuilderHistory({
    query: {
      queryKey: [...getListDeletedCircuitBuilderHistoryQueryKey(), userId],
      retry: 1,
      refetchOnMount: 'always',
    },
  });
  const buildAbortControllerRef = useRef<AbortController | null>(null);
  const proposalReviewAbortControllerRef = useRef<AbortController | null>(null);
  const reviewLoopAbortControllerRef = useRef<AbortController | null>(null);
  const visionReviewAbortControllerRef = useRef<AbortController | null>(null);
  const proposalReviewLayoutRepairActiveRef = useRef(false);
  const historySyncMutation = useSyncCircuitBuilderHistory();
  const historyDeleteMutation = useDeleteCircuitBuilderHistory();
  const chatMutation = useChatWithCircuitBuilder({
    mutation: {
      mutationKey: getChatWithCircuitBuilderMutationKey(),
      mutationFn: ({ data }) => chatWithCircuitBuilder(data, {
        signal: buildAbortControllerRef.current?.signal,
      }),
    },
  });
  const proposalReviewMutation = useReviewCircuitProposal({
    mutation: {
      mutationFn: ({ data }) => reviewCircuitProposal(data, {
        signal: proposalReviewAbortControllerRef.current?.signal,
      }),
    },
  });
  const visionReviewMutation = useReviewCircuitBuilderImage({
    mutation: {
      mutationKey: getReviewCircuitBuilderImageMutationKey(),
      mutationFn: ({ data }) => reviewCircuitBuilderImage(data, {
        signal: visionReviewAbortControllerRef.current?.signal,
      }),
    },
  });
  const proposalReviewLearningMutation = useSaveCircuitBuilderProposalReviewLearning();
  const feedbackMutation = useSaveCircuitBuilderFeedback();
  const repairLessonMutation = useSaveCircuitBuilderRepairLesson();
  const historyImportMutation = useLearnFromCircuitBuilderHistory();
  const usageQuery = useGetAiUsage({
    query: { queryKey: getGetAiUsageQueryKey(), retry: 1 },
  });
  const [historyBootstrap] = useState(() => readBuilderHistoryBootstrap(storageKey, currentSpec));
  const [autoRetryEnabled, setAutoRetryEnabled] = useState(
    () => readAutoRetryPreference(autoRetryStorageKey),
  );
  const [sessions, setSessions] = useState<BuilderHistoryEntry[]>(historyBootstrap.sessions);
  const [activeSessionId, setActiveSessionId] = useState(historyBootstrap.active.id);
  const [saved, setSaved] = useState<SavedState>(historyBootstrap.active.saved);
  const [mode, setMode] = useState<ChatMode>(historyBootstrap.active.mode);
  const [playgroundBuildPending, setPlaygroundBuildPending] = useState(false);
  const [playgroundBuildError, setPlaygroundBuildError] = useState('');
  const [playgroundSpecCopyState, setPlaygroundSpecCopyState] =
    useState<{ messageId: string; state: 'copied' | 'error' } | null>(null);
  const [reviewImageDataUrl, setReviewImageDataUrl] = useState<string | null>(null);
  const [reviewImageError, setReviewImageError] = useState('');
  const [reviewLoopError, setReviewLoopError] = useState('');
  const [reviewContinuationPending, setReviewContinuationPending] = useState(false);
  const [visionReviewPending, setVisionReviewPending] = useState(false);
  const [applyChangedWorkbenchOpen, setApplyChangedWorkbenchOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyDeleteTarget, setHistoryDeleteTarget] = useState<BuilderHistoryEntry | null>(null);
  const [historyDeleteError, setHistoryDeleteError] = useState('');
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [historySaveError, setHistorySaveError] = useState('');
  const [historyHydrated, setHistoryHydrated] = useState(false);
  const [historyImportStatus, setHistoryImportStatus] =
    useState<CircuitBuilderMemoryImportStatus>({ kind: 'idle' });
  const [clearChatOpen, setClearChatOpen] = useState(false);
  const [appliedProposalFeedback, setAppliedProposalFeedback] = useState<{
    id: number;
    circuitTitle: string;
    requestSummary: string;
    specSignature: string;
  } | null>(null);
  const appliedProposalFeedbackIdRef = useRef(0);
  const rejectedProposalReviewSignatureRef = useRef<string | null>(null);
  const [proposalSvg, setProposalSvg] = useState('');
  const [proposalQualityReview, setProposalQualityReview] =
    useState<ProposalQualityReviewState>({ kind: 'idle' });
  const [layoutRepairNotice, setLayoutRepairNotice] = useState('');
  const [proposalError, setProposalError] = useState('');
  const [repairLessonNotice, setRepairLessonNotice] =
    useState<RepairLessonNotice | null>(null);
  const [dismissedRepairNoticeKey, setDismissedRepairNoticeKey] =
    useState<string | null>(null);
  const [rejectedProposalSvg, setRejectedProposalSvg] = useState('');
  const [rejectedPreviewOpen, setRejectedPreviewOpen] = useState(false);
  const [proposalPreviewOpen, setProposalPreviewOpen] = useState(false);
  const [rejectedSpecCopyState, setRejectedSpecCopyState] = useState<RejectedSpecCopyState>('idle');
  const [externalFixCopiedContextKey, setExternalFixCopiedContextKey] = useState<string | null>(null);
  const [externalFixCopyState, setExternalFixCopyState] = useState<RejectedSpecCopyState>('idle');
  const [componentLibraryOpen, setComponentLibraryOpen] = useState(false);
  const [briefEditing, setBriefEditing] = useState(false);
  const [briefGoalDraft, setBriefGoalDraft] = useState('');
  const [briefRequirementsDraft, setBriefRequirementsDraft] = useState('');
  const [briefAssumptionsDraft, setBriefAssumptionsDraft] = useState('');
  const [briefOpenQuestionsDraft, setBriefOpenQuestionsDraft] = useState('');
  const [requestCycleActive, setRequestCycleActive] = useState(false);
  const [isStoppingWork, setIsStoppingWork] = useState(false);
  const [externalFixFeedback, setExternalFixFeedback] = useState('');
  const [externalFixValidationPending, setExternalFixValidationPending] = useState(false);
  const [repairStopAvailable, setRepairStopAvailable] = useState(false);
  const [repairStopRequested, setRepairStopRequested] = useState(false);
  const repairState = saved.repair;
  const proposal = repairState.proposal ?? null;
  const reviewSession = saved.reviewSession ?? null;
  const canContinueAppliedReview = !proposal &&
    !!reviewSession &&
    ['preview', 'visual-review'].includes(reviewSession.phase);
  const storedProposalValidation = repairState.proposalValidation ?? null;
  const proposalValidation = storedProposalValidation;
  const proposalRepairLesson = repairState.proposalRepairLesson ?? null;
  const rejectedProposalSpec = repairState.rejectedProposalSpec ?? null;
  const externalFixDraft = repairState.externalFixDraft;
  const externalFixDraftRef = useRef(externalFixDraft);
  externalFixDraftRef.current = externalFixDraft;
  const composerDraft = repairState.composerDraft;
  const lastRequest = repairState.lastRequest ?? null;
  const lastProtectedElementsBaseSpec = repairState.lastProtectedElementsBaseSpec ?? null;
  const retryAttempt = repairState.retryAttempt;
  const retryKind = repairState.retryKind ?? null;
  const retryFeedback = repairState.retryFeedback ?? null;
  const repairDiagnostics = repairState.repairDiagnostics;
  const updateRepairState = (patch: Partial<RepairState>) => {
    setSaved((current) => ({
      ...current,
      repair: updateRepairRecoveryState(current.repair, patch),
    }));
  };
  const setReviewSession = (value: CircuitBuilderReviewLoopSession | null) => {
    setSaved((current) => ({
      ...current,
      ...(value ? { reviewSession: value } : { reviewSession: undefined }),
    }));
    setReviewImageDataUrl(null);
    setReviewImageError('');
    setReviewLoopError('');
  };
  const updateReviewSession = (patch: Partial<CircuitBuilderReviewLoopSession>) => {
    setSaved((current) => current.reviewSession
      ? {
          ...current,
          reviewSession: { ...current.reviewSession, ...patch },
        }
      : current);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(autoRetryStorageKey, String(autoRetryEnabled));
    } catch {
      // Keep the in-memory setting usable if browser storage is unavailable.
    }
  }, [autoRetryEnabled, autoRetryStorageKey]);
  const setRepairStatus = (status: RepairState['status']) => updateRepairState({ status });
  const setProposal = (value: RepairState['proposal'] | null) => {
    if (!value) setProposalPreviewOpen(false);
    setSaved((current) => ({
      ...current,
      repair: updateRepairRecoveryState(current.repair, {
        proposal: value ?? undefined,
        status: value
          ? 'staged'
          : current.repair.rejectedProposalSpec
            ? 'rejected'
            : 'idle',
      }),
    }));
  };
  const setProposalValidation = (value: RepairState['proposalValidation'] | null) =>
    updateRepairState({
      proposalValidation: value
        ? {
            errors: value.errors.slice(0, 40).map((finding) => finding.slice(0, 3000)),
            warnings: value.warnings.slice(0, 40).map((warning) => warning.slice(0, 3000)),
            ...(value.topologyErrors
              ? { topologyErrors: value.topologyErrors.slice(0, 40).map((item) => item.slice(0, 3000)) }
              : {}),
            ...(value.topologyWarnings
              ? { topologyWarnings: value.topologyWarnings.slice(0, 40).map((item) => item.slice(0, 3000)) }
              : {}),
          }
        : undefined,
    });
  const setProposalRepairLesson = (value: RepairState['proposalRepairLesson'] | null) =>
    updateRepairState({
      proposalRepairLesson: value
        ? {
            ...value,
            findings: value.findings.slice(0, 12).map((finding) => finding.slice(0, 700)),
            ...(value.context ? { context: value.context.slice(0, 1600) } : {}),
            content: value.content?.slice(0, 300) ?? null,
          }
        : undefined,
    });
  const setRejectedProposalSpec = (value: CircuitBuildChatInput['currentSpec'] | null) =>
    updateRepairState({
      rejectedProposalSpec: value ?? undefined,
      status: value ? 'rejected' : proposal ? 'staged' : 'idle',
    });
  const setExternalFixDraft = (value: string) =>
    updateRepairState({ externalFixDraft: value.slice(0, 50000) });
  const setComposerDraft = (value: string) =>
    updateRepairState({ composerDraft: value.slice(0, 10000) });
  const setLastRequest = (value: CircuitBuildChatInput | null) =>
    updateRepairState({ lastRequest: value ?? undefined });
  const setLastProtectedElementsBaseSpec = (
    value: CircuitBuildChatInput['currentSpec'] | null,
  ) => updateRepairState({ lastProtectedElementsBaseSpec: value ?? undefined });
  const setRetryAttempt = (value: number) => updateRepairState({ retryAttempt: value });
  const setRetryKind = (value: BuildRetryKind | null) =>
    updateRepairState({ retryKind: value ?? undefined });
  const setRetryFeedback = (value: RetryFeedback | null) =>
    updateRepairState({
      retryFeedback: value
        ? {
            ...value,
            message: value.message.slice(0, 3000),
            ...(value.validationFindings
              ? { validationFindings: value.validationFindings.slice(0, 40).map((item) => item.slice(0, 3000)) }
              : {}),
            ...(value.validationWarnings
              ? { validationWarnings: value.validationWarnings.slice(0, 40).map((item) => item.slice(0, 3000)) }
              : {}),
          }
        : undefined,
    });
  const setRepairDiagnostics = (value: RepairState['repairDiagnostics']) =>
    updateRepairState({
      repairDiagnostics: value.slice(-20).map((diagnostic) => ({
        ...diagnostic,
        validationErrors: diagnostic.validationErrors.slice(0, 40).map((item) => item.slice(0, 3000)),
        validationWarnings: diagnostic.validationWarnings.slice(0, 40).map((item) => item.slice(0, 3000)),
      })),
    });
  const composerRef = useRef<CircuitBuilderComposerHandle>(null);
  const externalFixValidationRef = useRef(false);
  const activeSessionIdRef = useRef(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const handledJsonRepairRequestRef = useRef<number | null>(null);
  const observedWorkbenchRepairRef = useRef<{
    sessionId: string;
    spec: CircuitSpec;
    findings: string[];
  } | null>(null);
  const applyingProposalSpecRef = useRef<string | null>(null);
  const proposalReviewRunIdRef = useRef(0);
  const stopRepairAfterAttemptRef = useRef(false);
  const pendingRestoreRef = useRef<{
    sessionId: string;
    specSignature: string;
    spec: CircuitBuildChatInput['currentSpec'];
  } | null>(
    historyBootstrap.restoreSpec
      ? {
          sessionId: historyBootstrap.active.id,
          specSignature: JSON.stringify(historyBootstrap.restoreSpec),
          spec: historyBootstrap.restoreSpec,
        }
      : null,
  );
  const historyImportAttemptedForUser = useRef<string | null>(null);
  const historyBootstrapCompleteRef = useRef(false);
  const lastHistorySaveSignatureRef = useRef(new Map<string, string>());
  const pendingHistorySyncSignatureRef = useRef(new Map<string, string>());
  const pendingHistorySyncTimersRef = useRef(new Map<string, number>());
  const activeSession = sessions.find((session) => session.id === activeSessionId) ?? historyBootstrap.active;
  const historyForMemory = useMemo(() => {
    const currentSession = createBuilderHistorySession({
      id: activeSessionId,
      saved,
      currentSpec,
      mode,
      now: Date.now(),
      createdAt: activeSession.createdAt,
    });
    return getBuilderHistoryMemoryExcerpts(
      upsertBuilderHistorySession(sessions, currentSession),
    );
  }, [activeSession.createdAt, activeSessionId, currentSpec, mode, saved, sessions]);
  const syncHistorySessions = useCallback(async (historySessions: readonly BuilderHistoryEntry[]) => {
    for (let offset = 0; offset < historySessions.length; offset += 5) {
      await historySyncMutation.mutateAsync({
        data: { sessions: historySessions.slice(offset, offset + 5) },
      });
    }
  }, [historySyncMutation.mutateAsync]);
  const saveRepairLesson = useCallback(async (draft: ProposalRepairLesson): Promise<boolean> => {
    setRepairLessonNotice({ kind: 'saving', message: 'Saving repair lesson…' });
    const useEvidence = !draft.content?.trim();
    const data: CircuitBuilderRepairLessonInput = useEvidence
      ? {
          kind: 'learn',
          beforeSpec: draft.beforeSpec,
          afterSpec: draft.afterSpec,
          findings: draft.findings.slice(0, 12).map((finding) => finding.slice(0, 700)),
          ...(draft.context ? { context: draft.context.slice(0, 1600) } : {}),
        }
      : { kind: 'save', content: draft.content!.trim().slice(0, 300) };

    try {
      const result = await repairLessonMutation.mutateAsync({ data });
      await queryClient.invalidateQueries({
        queryKey: getListCircuitBuilderMemoriesQueryKey(),
      });
      if (useEvidence) {
        void queryClient.invalidateQueries({ queryKey: getGetAiUsageQueryKey() });
      }
      setRepairLessonNotice(
        result.shared
          ? {
              kind: result.saved ? 'saved' : 'known',
              message: 'A generalized repair lesson is available to all Circuit Studio users.',
            }
          : result.lesson
          ? {
              kind: result.saved ? 'saved' : 'known',
              message: result.saved
                  ? 'Repair lesson saved for similar issues.'
                : 'This repair lesson is already saved.',
            }
          : {
              kind: 'none',
              message: 'No reusable repair lesson found.',
            },
      );
      return true;
    } catch (error) {
      setRepairLessonNotice({
        kind: 'error',
        message: 'Circuit applied, but its repair lesson could not be saved.',
      });
      return false;
    }
  }, [queryClient, repairLessonMutation.mutateAsync]);

  useEffect(() => {
    if (!repairLessonNotice || repairLessonNotice.kind === 'saving') return;
    const timeout = window.setTimeout(
      () => setRepairLessonNotice(null),
      repairLessonNotice.kind === 'error' ? 8_000 : 5_000,
    );
    return () => window.clearTimeout(timeout);
  }, [repairLessonNotice]);

  const saveProposalReviewLearning = useCallback(async (
    review: CircuitProposalReview,
  ): Promise<boolean> => {
    if (!review.learningToken) return false;
    try {
      const result = await proposalReviewLearningMutation.mutateAsync({
        data: { token: review.learningToken },
      });
      if (!result.saved) return false;
      void queryClient.invalidateQueries({ queryKey: getListCircuitBuilderMemoriesQueryKey() });
      void queryClient.invalidateQueries({
        queryKey: getListCircuitBuilderSharedReviewInsightsQueryKey(),
      });
      return true;
    } catch {
      return false;
    }
  }, [proposalReviewLearningMutation.mutateAsync, queryClient]);

  const clearProposalQualityReview = () => {
    setProposalPreviewOpen(false);
    proposalReviewRunIdRef.current += 1;
    proposalReviewAbortControllerRef.current?.abort();
    proposalReviewAbortControllerRef.current = null;
    if (proposalReviewLayoutRepairActiveRef.current) {
      buildAbortControllerRef.current?.abort();
    }
    proposalReviewLayoutRepairActiveRef.current = false;
    setProposalQualityReview({ kind: 'idle' });
    setLayoutRepairNotice('');
  };

  const stopBuilderWork = () => {
    setIsStoppingWork(true);
    buildAbortControllerRef.current?.abort();
  };

  useEffect(() => () => {
    buildAbortControllerRef.current?.abort();
    proposalReviewAbortControllerRef.current?.abort();
    reviewLoopAbortControllerRef.current?.abort();
    visionReviewAbortControllerRef.current?.abort();
  }, []);

  const runLayoutRepair = useCallback(async (
    spec: NonNullable<CircuitBuildChatInput['currentSpec']>,
    originalRequest: CircuitBuildChatInput,
    brief: CircuitDesignBrief,
    findings: string[],
  ): Promise<LayoutRepairOutcome> => {
    if (!window.CircuitDraw) {
      return {
        kind: 'failure',
        message: 'The layout repair service is unavailable; the original proposal was kept.',
      };
    }
    const layoutRequest = buildLayoutRepairRequest(
      originalRequest,
      brief,
      spec,
      findings,
    );
    const abortController = new AbortController();
    buildAbortControllerRef.current = abortController;
    let latestBrief = brief;
    setRetryAttempt(0);
    setRetryKind(null);
    chatMutation.reset();

    try {
      const result = await runCircuitBuildAttempts({
        initialRequest: layoutRequest,
        initialProtectedSpec: spec,
        autoRetryEnabled,
        signal: abortController.signal,
        getConnectivitySignature: (candidate) =>
          getConnectivitySignature(candidate as CircuitSpec, true),
        send: (workingRequest) => chatMutation.mutateAsync({ data: workingRequest }),
        getProposal: (response) => response.proposal?.spec ?? null,
        inspectProposal: (candidate, response) =>
          inspectLayoutProposal(candidate, response.proposal?.topology),
        prepareResponse: (rawResponse) => {
          const response = materializeProposalTopology(rawResponse);
          if (!response.proposal?.spec || !window.CircuitDraw) return response;
          const beforeConnectivity = getConnectivitySignature(response.proposal.spec, true);
          const autoFixed = window.CircuitDraw.autoFix(response.proposal.spec);
          const afterConnectivity = getConnectivitySignature(autoFixed.spec, true);
          if (
            autoFixed.changes.length &&
            !hasStablePinConnectivitySignature(beforeConnectivity, afterConnectivity)
          ) return response;
          return autoFixed.changes.length
            ? {
                ...response,
                proposal: {
                  ...response.proposal,
                  spec: preserveTopologyMaterializationErrors(
                    response.proposal.spec,
                    autoFixed.spec,
                  ),
                },
              }
            : response;
        },
        getProtectedCircuitSignature: (candidate) =>
          getLayoutInvariantSignature(candidate as NonNullable<CircuitBuildChatInput['currentSpec']>),
        getProtectedCircuitChanges: (baseline, candidate) =>
          getLayoutInvariantChanges(
            baseline as NonNullable<CircuitBuildChatInput['currentSpec']>,
            candidate as NonNullable<CircuitBuildChatInput['currentSpec']>,
          ),
        makeRepairRequest: (response, validationFindings) =>
          keepRejectedTopologyInRepairContext(
            buildLayoutRepairRequest(
              originalRequest,
              latestBrief,
              response.proposal?.spec ?? spec,
              validationFindings,
            ),
            response.proposal?.topology,
          ),
        makeOutputRepairRequest: buildOutputRepairRequest,
        onResponse: (response) => {
          latestBrief = response.brief ?? latestBrief;
        },
        onRetry: (attempt, kind) => {
          setRetryAttempt(attempt);
          setRetryKind(kind);
        },
      });
      void queryClient.invalidateQueries({ queryKey: getGetAiUsageQueryKey() });

      const candidate = result.response.proposal;
      const candidateSpec = candidate?.spec;
      const inspection = result.proposalInspection;
      if (!candidateSpec || !inspection || inspection.validation.errors.length || !inspection.svg) {
        return {
          kind: 'failure',
          message: 'The layout attempt could not be rendered; the original proposal was kept.',
        };
      }

      if (
        getLayoutInvariantSignature(spec) !== getLayoutInvariantSignature(candidateSpec)
      ) {
        return {
          kind: 'failure',
          message: 'The layout attempt changed a component or its details; the original proposal was kept.',
        };
      }

      try {
        const beforeNetlist = getCircuitNetlistSignature(window.CircuitDraw.netlist(spec, true));
        const afterNetlist = getCircuitNetlistSignature(window.CircuitDraw.netlist(candidateSpec, true));
        if (beforeNetlist !== afterNetlist) {
          return {
            kind: 'failure',
            message: 'The layout attempt changed pin-to-pin connectivity; the original proposal was kept.',
          };
        }
      } catch {
        return {
          kind: 'failure',
          message: 'Studio could not verify the pin-to-pin connections after reflow; the original proposal was kept.',
        };
      }

      return {
        kind: 'success',
        proposal: {
          summary: candidate.summary,
          spec: candidateSpec,
        },
        inspection,
      };
    } catch (error) {
      const remainingLayoutFindings = error instanceof CircuitBuildAttemptError
        ? error.validationFindings.filter((finding) => finding.includes('Visual layout issue')).length
        : 0;
      return {
        kind: 'failure',
        message: remainingLayoutFindings
          ? `Studio could not clear ${remainingLayoutFindings} visual layout issue${remainingLayoutFindings === 1 ? '' : 's'} without changing the circuit; the original proposal was kept.`
          : 'The layout attempt could not be completed; the original proposal was kept.',
      };
    } finally {
      if (buildAbortControllerRef.current === abortController) {
        buildAbortControllerRef.current = null;
      }
      setIsStoppingWork(false);
    }
  }, [autoRetryEnabled, chatMutation.mutateAsync, queryClient]);

  const runProposalQualityReview = useCallback(async (
    spec: CircuitSpec,
    originalRequest: string,
    brief: CircuitDesignBrief,
    options?: {
      automaticLayoutRepair?: boolean;
      buildRequest?: CircuitBuildChatInput;
    },
  ) => {
    const runId = ++proposalReviewRunIdRef.current;
    const abortController = new AbortController();
    proposalReviewAbortControllerRef.current = abortController;
    proposalReviewLayoutRepairActiveRef.current = false;
    setProposalQualityReview({ kind: 'loading' });
    setLayoutRepairNotice('');
    try {
      let firstReview: CircuitProposalReview | null = null;
      try {
        firstReview = await proposalReviewMutation.mutateAsync({
          data: {
            spec,
            originalRequest: originalRequest.slice(0, 6000) || 'Review this staged circuit proposal.',
            brief,
          },
        });
        void queryClient.invalidateQueries({ queryKey: getGetAiUsageQueryKey() });
      } catch {
        // Structural layout notes may be shown, but cannot replace the AI review.
      }
      if (proposalReviewRunIdRef.current !== runId) return;

      if (!firstReview) {
        const fallbackWarnings = window.CircuitDraw?.layoutWarnings(spec).slice(0, 5) ?? [];
        setProposalQualityReview({
          kind: 'unavailable',
          ...(fallbackWarnings.length
            ? {
                fallbackReview: {
                  commendations: [],
                  intentConcerns: [],
                  readabilityWarnings: fallbackWarnings,
                  unknowns: [],
                },
              }
            : {}),
        });
        return;
      }

      const initialReview = withLayoutWarnings(firstReview, spec);
      if (
        options?.automaticLayoutRepair &&
        options.buildRequest &&
        initialReview.readabilityWarnings.length
      ) {
        setLayoutRepairNotice(
          'Studio found readability issues and is trying a layout-only repair. The original will stay unless its parts and connections match.',
        );
        proposalReviewLayoutRepairActiveRef.current = true;
        let outcome: LayoutRepairOutcome;
        try {
          outcome = await runLayoutRepair(
            spec,
          includeProposalReviewGuidance(options.buildRequest, initialReview),
            brief,
            initialReview.readabilityWarnings,
          );
        } finally {
          proposalReviewLayoutRepairActiveRef.current = false;
        }
        if (proposalReviewRunIdRef.current !== runId) return;
        if (outcome.kind === 'failure') {
          const finalReview = {
            ...initialReview,
            readabilityWarnings: [
              ...initialReview.readabilityWarnings.slice(0, 4),
              outcome.message,
            ],
          };
          setLayoutRepairNotice(outcome.message);
          const learningSaved = await saveProposalReviewLearning(finalReview);
          if (proposalReviewRunIdRef.current !== runId) return;
          setProposalQualityReview({ kind: 'ready', review: finalReview, learningSaved });
          return;
        }

        setProposal(outcome.proposal);
        setProposalSvg(outcome.inspection.svg);
        setProposalValidation(outcome.inspection.validation);
        setProposalError('');
        setLayoutRepairNotice(
          'Layout updated after Studio confirmed the same parts and pin-to-pin connections.',
        );

        let finalReview: CircuitProposalReview | null = null;
        try {
          finalReview = await proposalReviewMutation.mutateAsync({
            data: {
              spec: outcome.proposal.spec,
              originalRequest: originalRequest.slice(0, 6000) || 'Review this staged circuit proposal.',
              brief,
            },
          });
          void queryClient.invalidateQueries({ queryKey: getGetAiUsageQueryKey() });
        } catch {
          // Do not save first-pass notes for a proposal changed by automatic layout.
        }
        if (proposalReviewRunIdRef.current !== runId) return;

        if (!finalReview) {
          const fallbackWarnings =
            window.CircuitDraw?.layoutWarnings(outcome.proposal.spec).slice(0, 5) ?? [];
          setProposalQualityReview({
            kind: 'unavailable',
            ...(fallbackWarnings.length
              ? {
                  fallbackReview: {
                    commendations: [],
                    intentConcerns: [],
                    readabilityWarnings: fallbackWarnings,
                    unknowns: [],
                  },
                }
              : {}),
          });
          setLayoutRepairNotice(
            'The layout was updated, but its final AI review is unavailable. Retry the review before continuing.',
          );
          return;
        }

        const settledReview = withLayoutWarnings(finalReview, outcome.proposal.spec);
        const learningSaved = await saveProposalReviewLearning(settledReview);
        if (proposalReviewRunIdRef.current !== runId) return;
        setProposalQualityReview({
          kind: 'ready',
          review: settledReview,
          learningSaved,
        });
        return;
      }

      const learningSaved = await saveProposalReviewLearning(initialReview);
      if (proposalReviewRunIdRef.current !== runId) return;
      setProposalQualityReview({
        kind: 'ready',
        review: initialReview,
        learningSaved,
      });
    } finally {
      if (proposalReviewAbortControllerRef.current === abortController) {
        proposalReviewAbortControllerRef.current = null;
      }
      proposalReviewLayoutRepairActiveRef.current = false;
    }
  }, [proposalReviewMutation.mutateAsync, queryClient, runLayoutRepair, saveProposalReviewLearning]);

  const retryProposalLayout = () => {
    if (proposalQualityReview.kind !== 'ready') return;
    const spec = proposal?.spec ? asCircuitSpec(proposal.spec) : null;
    if (!spec || !lastRequest) return;
    const brief = saved.brief;
    const buildRequest = includeProposalReviewGuidance(normalizeCircuitBuildRequest({
      ...lastRequest,
      mode: 'build',
      currentSpec: spec,
      brief,
    }), proposalQualityReview.review);
    void runProposalQualityReview(
      spec,
      buildRequest.message,
      brief,
      { automaticLayoutRepair: true, buildRequest },
    );
  };

  const retryProposalQualityReview = () => {
    if (proposalQualityReview.kind === 'loading') return;
    const spec = asCircuitSpec(proposal?.spec ?? rejectedProposalSpec);
    if (!spec) return;
    void runProposalQualityReview(
      spec,
      lastRequest?.message ?? 'Review this staged circuit proposal.',
      saved.brief,
    );
  };

  const retryProposalReviewLearning = () => {
    const current = proposalQualityReview;
    if (current.kind !== 'ready' || current.learningSaved) return;
    void saveProposalReviewLearning(current.review).then((learningSaved) => {
      if (!learningSaved) return;
      setProposalQualityReview((latest) =>
        latest.kind === 'ready' && latest.review === current.review
          ? { ...latest, learningSaved: true }
          : latest,
      );
    });
  };

  const saveProposalFeedback = async (input: CircuitBuilderFeedbackInput) => {
    const result = await feedbackMutation.mutateAsync({ data: input });
    if (!result.saved) {
      throw new Error('Feedback could not be saved. Please try again.');
    }
    await queryClient.invalidateQueries({
      queryKey: getListCircuitBuilderMemoriesQueryKey(),
    });
  };

  useEffect(() => {
    if (hasUnappliedJsonEdits) return;
    const current = currentSpec as CircuitSpec | null;
    if (!current) {
      observedWorkbenchRepairRef.current = null;
      return;
    }

    const findings = validationFindings
      .slice(0, 12)
      .map((finding) => finding.slice(0, 700));
    const previous = observedWorkbenchRepairRef.current;
    const currentSignature = JSON.stringify(current);
    if (
      previous?.sessionId === activeSessionId &&
      previous.findings.length > 0 &&
      findings.length === 0 &&
      JSON.stringify(previous.spec) !== currentSignature
    ) {
      if (applyingProposalSpecRef.current === currentSignature) {
        applyingProposalSpecRef.current = null;
      } else if (isSameRepairDraft(previous.spec, current)) {
        void saveRepairLesson({
          content: null,
          beforeSpec: previous.spec,
          afterSpec: current,
          findings: previous.findings,
          context: 'The user manually corrected this workbench draft after CircuitDraw reported the listed issues.',
        });
      }
    }

    observedWorkbenchRepairRef.current = findings.length
      ? { sessionId: activeSessionId, spec: current, findings }
      : null;
  }, [
    activeSessionId,
    currentSpec,
    hasUnappliedJsonEdits,
    saveRepairLesson,
    validationFindings,
  ]);

  const runHistoryImport = useCallback(async () => {
    if (!historyForMemory.length) return;
    setHistoryImportStatus({ kind: 'loading' });
    try {
      const result = await historyImportMutation.mutateAsync({
        data: { conversations: historyForMemory },
      });
      const savedResult = {
        learnedCount: result.learnedCount,
        conversationCount: historyForMemory.length,
      };
      try {
        window.localStorage.setItem(
          `circuit-studio-history-memory-import-v1:${userId}`,
          JSON.stringify(savedResult),
        );
      } catch {
        // Assumptions are saved to the account; this marker only avoids re-importing in this browser.
      }
      setHistoryImportStatus({ kind: 'done', ...savedResult });
      void queryClient.invalidateQueries({
        queryKey: getListCircuitBuilderMemoriesQueryKey(),
      });
    } catch {
      setHistoryImportStatus({ kind: 'error' });
    }
  }, [historyForMemory, historyImportMutation.mutateAsync, queryClient, userId]);

  useEffect(() => {
    if (historyBootstrapCompleteRef.current) return;

    if (historyQuery.isError) {
      setHistoryHydrated(true);
      setHistorySaveError('Could not load account history. Existing conversations remain available on this device.');
      return;
    }
    if (historyDeletionsQuery.isError) {
      setHistoryHydrated(true);
      setHistorySaveError('Could not check deleted account history. Existing conversations remain available on this device.');
      return;
    }
    if (!historyQuery.isSuccess || !historyDeletionsQuery.isSuccess) return;

    const deletedSessionIds = new Set(
      (historyDeletionsQuery.data ?? []).map((deletion) => deletion.sessionId),
    );
    const accountSessions = (historyQuery.data ?? [])
      .map(normalizeAccountHistorySession)
      .filter((session): session is BuilderHistoryEntry =>
        !!session && !deletedSessionIds.has(session.id),
      );
    const hasLocalHistory = historyBootstrap.hasStoredHistory ||
      historyBootstrap.hasLegacyConversation ||
      sessions.some((session) => session.saved.messages.some((message) => message.id !== 'welcome'));
    const localSessions = hasLocalHistory
      ? filterDeletedBuilderHistorySessions(sessions, deletedSessionIds)
      : [];
    const mergedSessions = mergeBuilderHistorySessions(localSessions, accountSessions);
    const fallbackSession = deletedSessionIds.has(historyBootstrap.active.id)
      ? createBuilderHistorySession({
          id: createHistoryId(),
          saved: normalizeSavedState(null),
          currentSpec,
          mode: 'chat',
        })
      : historyBootstrap.active;
    const availableSessions = mergedSessions.length ? mergedSessions : [fallbackSession];
    const localActiveId = hasLocalHistory ? activeSessionId : '';
    const restoredSession = availableSessions.find((session) => session.id === localActiveId) ??
      availableSessions[0];

    historyBootstrapCompleteRef.current = true;
    setHistoryHydrated(true);
    setHistorySaveError('');
    setSessions(availableSessions);
    setActiveSessionId(restoredSession.id);
    setSaved(restoredSession.saved);
    setMode(restoredSession.mode);
    if (accountSessions.length) historyImportAttemptedForUser.current = userId;

    try {
      window.localStorage.setItem(activeSessionStorageKey, restoredSession.id);
    } catch {
      // The account copy is still available if browser storage is blocked.
    }

    if (JSON.stringify(currentSpec) !== JSON.stringify(restoredSession.currentSpec)) {
      pendingRestoreRef.current = {
        sessionId: restoredSession.id,
        specSignature: JSON.stringify(restoredSession.currentSpec),
        spec: restoredSession.currentSpec,
      };
      onApplySpec(restoredSession.currentSpec, 'history');
    }

    const sessionsToSync = getBuilderHistorySyncCandidates(localSessions, accountSessions);
    if (sessionsToSync.length) {
      void syncHistorySessions(sessionsToSync)
        .then(() => setHistorySaveError(''))
        .catch(() => {
          setHistorySaveError('Could not sync conversation history to your account. This device still has its local copy.');
        });
    }
  }, [
    activeSessionId,
    activeSessionStorageKey,
    currentSpec,
    historyBootstrap,
    historyQuery.data,
    historyQuery.isError,
    historyQuery.isSuccess,
    historyDeletionsQuery.data,
    historyDeletionsQuery.isError,
    historyDeletionsQuery.isSuccess,
    onApplySpec,
    sessions,
    syncHistorySessions,
    userId,
  ]);

  useEffect(() => {
    if (
      !historyBootstrapCompleteRef.current ||
      !historyForMemory.length ||
      historyImportAttemptedForUser.current === userId
    ) {
      return;
    }
    historyImportAttemptedForUser.current = userId;

    let previousResult: string | null = null;
    try {
      previousResult = window.localStorage.getItem(
        `circuit-studio-history-memory-import-v1:${userId}`,
      );
    } catch {
      // Continue with the one-time scan if browser storage is unavailable.
    }

    if (previousResult) {
      try {
        const parsed: unknown = JSON.parse(previousResult);
        const record = parsed && typeof parsed === 'object'
          ? parsed as Record<string, unknown>
          : {};
        setHistoryImportStatus({
          kind: 'done',
          ...(typeof record.learnedCount === 'number'
            ? { learnedCount: record.learnedCount }
            : {}),
          ...(typeof record.conversationCount === 'number'
            ? { conversationCount: record.conversationCount }
            : {}),
        });
      } catch {
        setHistoryImportStatus({ kind: 'done' });
      }
      return;
    }

    void runHistoryImport();
  }, [historyForMemory.length, runHistoryImport, userId]);

  useEffect(() => {
    onProposalStateChange(!!proposal);
  }, [proposal, onProposalStateChange]);

  useEffect(() => () => {
    for (const timer of pendingHistorySyncTimersRef.current.values()) {
      window.clearTimeout(timer);
    }
    pendingHistorySyncTimersRef.current.clear();
    pendingHistorySyncSignatureRef.current.clear();
  }, []);

  useEffect(() => {
    if (!proposal) {
      setProposalSvg('');
      return;
    }
    const inspection = inspectProposal(
      proposal.spec,
      undefined,
      proposal.summary.startsWith('External correction:') ? 'user-authored' : 'ai-build',
    );
    setProposalSvg(inspection.svg);
    if (!proposalValidation) setProposalValidation(inspection.validation);
  }, [proposal]);

  useEffect(() => {
    setRejectedProposalSvg(renderRejectedProposalPreview(rejectedProposalSpec));
    if (!rejectedProposalSpec) setRejectedPreviewOpen(false);
  }, [rejectedProposalSpec]);

  useEffect(() => {
    const rejectedSpec = asCircuitSpec(rejectedProposalSpec);
    if (
      mode === 'build' ||
      !rejectedSpec ||
      !lastRequest ||
      lastRequest.mode !== 'build' ||
      !retryFeedback ||
      requestCycleActive ||
      chatMutation.isPending ||
      playgroundBuildPending ||
      proposal ||
      externalFixValidationPending ||
      proposalQualityReview.kind !== 'idle'
    ) return;

    const signature = JSON.stringify([
      activeSessionId,
      lastRequest.message,
      rejectedSpec,
    ]);
    if (rejectedProposalReviewSignatureRef.current === signature) return;
    rejectedProposalReviewSignatureRef.current = signature;
    void runProposalQualityReview(rejectedSpec, lastRequest.message, saved.brief);
  }, [
    activeSessionId,
    chatMutation.isPending,
    externalFixValidationPending,
    lastRequest,
    mode,
    playgroundBuildPending,
    proposal,
    proposalQualityReview.kind,
    rejectedProposalSpec,
    requestCycleActive,
    retryFeedback,
    runProposalQualityReview,
    saved.brief,
  ]);

  useLayoutEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      // Storage can be unavailable in private browsing; the session remains usable.
    }
  }, [saved, storageKey]);

  useEffect(() => {
    const restore = pendingRestoreRef.current;
    if (!restore || restore.sessionId !== activeSessionId) return;
    if (JSON.stringify(currentSpec) !== restore.specSignature) onApplySpec(restore.spec);
  }, []);

  useLayoutEffect(() => {
    if (!activeSessionId) return;
    const restore = pendingRestoreRef.current;
    if (restore?.sessionId === activeSessionId) {
      if (JSON.stringify(currentSpec) !== restore.specSignature) return;
      pendingRestoreRef.current = null;
    }

    const existing = sessions.find((session) => session.id === activeSessionId);
    const nextSession = createBuilderHistorySession({
      id: activeSessionId,
      saved,
      currentSpec,
      mode,
      now: getNextBuilderHistoryTimestamp(existing?.updatedAt),
      createdAt: existing?.createdAt,
    });
    const sessionChanged = !existing ||
      existing.title !== nextSession.title ||
      existing.mode !== nextSession.mode ||
      JSON.stringify(existing.saved) !== JSON.stringify(nextSession.saved) ||
      JSON.stringify(existing.currentSpec) !== JSON.stringify(nextSession.currentSpec);
    const nextSessions = sessionChanged
      ? upsertBuilderHistorySession(sessions, nextSession)
      : sessions;
    if (sessionChanged) setSessions(nextSessions);

    try {
      window.localStorage.setItem(historyStorageKey, JSON.stringify(nextSessions));
      window.localStorage.setItem(activeSessionStorageKey, activeSessionId);
      setHistorySaveError('');
    } catch {
      setHistorySaveError('This browser could not save a local copy. Account sync may still be available.');
    }

  }, [activeSessionId, saved, currentSpec, mode, sessions, historyStorageKey, activeSessionStorageKey]);

  useEffect(() => {
    if (
      !historyHydrated ||
      !historyBootstrapCompleteRef.current ||
      !historyQuery.isSuccess
    ) return;

    const restore = pendingRestoreRef.current;
    if (
      restore?.sessionId === activeSession.id &&
      JSON.stringify(currentSpec) !== restore.specSignature
    ) return;

    const signature = JSON.stringify(activeSession);
    if (
      lastHistorySaveSignatureRef.current.get(activeSession.id) === signature ||
      pendingHistorySyncSignatureRef.current.get(activeSession.id) === signature
    ) return;

    pendingHistorySyncSignatureRef.current.set(activeSession.id, signature);
    const previousTimer = pendingHistorySyncTimersRef.current.get(activeSession.id);
    if (previousTimer !== undefined) window.clearTimeout(previousTimer);
    const sessionToSync = activeSession;
    const timer = window.setTimeout(() => {
      pendingHistorySyncTimersRef.current.delete(sessionToSync.id);
      if (
        pendingHistorySyncSignatureRef.current.get(sessionToSync.id) !== signature
      ) return;
      pendingHistorySyncSignatureRef.current.delete(sessionToSync.id);
      lastHistorySaveSignatureRef.current.set(sessionToSync.id, signature);
      void syncHistorySessions([sessionToSync])
        .then(() => setHistorySaveError(''))
        .catch(() => {
          if (lastHistorySaveSignatureRef.current.get(sessionToSync.id) === signature) {
            lastHistorySaveSignatureRef.current.delete(sessionToSync.id);
          }
          setHistorySaveError('Could not sync conversation history to your account. This device still has its local copy.');
        });
    }, 450);
    pendingHistorySyncTimersRef.current.set(activeSession.id, timer);
  }, [
    activeSession,
    currentSpec,
    historyHydrated,
    historyQuery.isSuccess,
    syncHistorySessions,
  ]);

  const visibleMessages = saved.messages;
  const aiUnavailable = usageQuery.data ? !usageQuery.data.canUseAi : false;
  const currentSpecSignature = useMemo(
    () => JSON.stringify(currentSpec ?? null),
    [currentSpec],
  );
  const currentSpecFingerprint = useMemo(
    () => getCircuitSpecFingerprint(currentSpec),
    [currentSpec],
  );
  const repairNoticeKey = validationFindings.join('\u0000');

  useEffect(() => {
    if (!canRepairCurrentDraft || validationFindings.length === 0) {
      setDismissedRepairNoticeKey(null);
    }
  }, [canRepairCurrentDraft, validationFindings.length]);

  const localProposalState = useMemo(() => {
    if (!proposal) return null;
    return proposalValidation;
  }, [proposal, proposalValidation]);

  const externalFixContext = useMemo<ExternalCircuitFixContext | null>(() => {
    if (!rejectedProposalSpec || !retryFeedback) return null;
    const { reportedProblems, advisoryWarnings } = partitionExternalCircuitFixFindings(
      retryFeedback.validationFindings ?? [],
      retryFeedback.validationWarnings ?? [],
      retryFeedback.message,
    );
    return {
      rejectedSpec: rejectedProposalSpec as CircuitSpec,
      reportedProblems,
      advisoryWarnings,
      originalRequest: lastRequest?.message ?? '',
      designBrief: saved.brief,
    };
  }, [rejectedProposalSpec, retryFeedback, lastRequest, saved.brief]);
  const externalFixContextKey = externalFixContext
    ? getExternalCircuitFixContextKey(externalFixContext)
    : '';
  const externalFixContextKeyRef = useRef(externalFixContextKey);
  externalFixContextKeyRef.current = externalFixContextKey;
  const showExternalFixPaste = !!externalFixContext;

  useEffect(() => {
    if (!externalFixContextKey) {
      setExternalFixCopiedContextKey(null);
      setExternalFixCopyState('idle');
      setExternalFixDraft('');
      return;
    }
    if (externalFixDraft.trim()) {
      if (externalFixCopiedContextKey !== externalFixContextKey) {
        setExternalFixCopiedContextKey(externalFixContextKey);
      }
      return;
    }
    if (externalFixCopiedContextKey && externalFixCopiedContextKey !== externalFixContextKey) {
      setExternalFixCopiedContextKey(null);
      setExternalFixCopyState('idle');
    }
  }, [externalFixContextKey, externalFixCopiedContextKey, externalFixDraft]);

  useEffect(() => {
    if (!rejectedProposalSpec) setRejectedPreviewOpen(false);
  }, [rejectedProposalSpec]);

  const addMessage = (message: ThreadMessage) => {
    setSaved((current) => ({ ...current, messages: [...current.messages, message].slice(-60) }));
  };

  const copyRejectedSpec = async () => {
    if (!rejectedProposalSpec) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(rejectedProposalSpec, null, 2));
      setRejectedSpecCopyState('copied');
    } catch {
      setRejectedSpecCopyState('error');
    }
  };

  const copyPlaygroundOutput = async (message: ThreadMessage) => {
    const text = message.playgroundCircuitSpec ?? message.playgroundCircuitReply;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setPlaygroundSpecCopyState({ messageId: message.id, state: 'copied' });
    } catch {
      setPlaygroundSpecCopyState({ messageId: message.id, state: 'error' });
    }
  };

  const copyExternalCircuitFixPrompt = async () => {
    if (!externalFixContext || !externalFixContextKey) return;
    try {
      await navigator.clipboard.writeText(buildExternalCircuitFixPrompt(externalFixContext));
      setExternalFixDraft('');
      setExternalFixFeedback('');
      setExternalFixCopiedContextKey(externalFixContextKey);
      setExternalFixCopyState('copied');
    } catch {
      setExternalFixCopiedContextKey(null);
      setExternalFixCopyState('error');
    }
  };

  const readyForReview = () => {
    if (!proposal || !reviewSession || reviewContinuationPending || visionReviewPending) return;
    setReviewLoopError('');
    setProposalError('');
    const inspection = inspectProposal(
      proposal.spec,
      asCircuitTopology(proposal.topology),
      'ai-build',
    );
    setProposalValidation(inspection.validation);
    setProposalSvg('');
    setProposalPreviewOpen(false);
    setReviewSession({
      ...reviewSession,
      phase: 'findings',
      validation: inspection.validation,
      visionReview: undefined,
      visionModel: undefined,
      visionError: undefined,
    });
  };

  const submitReviewReport = async (continuation?: {
    request?: CircuitBuildChatInput;
    userMessageAlreadySaved?: boolean;
    draftRevisionAtStart?: number;
  }) => {
    const activeProposal = proposal;
    const session = reviewSession;
    const continuingAppliedReview = Boolean(
      !activeProposal &&
      session &&
      ['preview', 'visual-review'].includes(session.phase) &&
      continuation?.request,
    );
    const activeSpec = activeProposal?.spec ?? (
      continuingAppliedReview
        ? continuation?.request?.currentSpec ?? currentSpec
        : null
    );
    const activeBrief = continuation?.request?.brief ?? session?.designBrief;
    const validation = session?.validation ?? proposalValidation;
    if (
      !activeSpec ||
      !session ||
      (!activeProposal && !continuingAppliedReview) ||
      !validation ||
      reviewContinuationPending ||
      visionReviewPending ||
      requestCycleActive
    ) return;

    const visualContext = session.visionReview
      ? [
          'Groq Vision report for the current rendered image (visual guidance only; not electrical validation, simulation, or safety certification):',
          JSON.stringify(session.visionReview),
        ].join('\n')
      : '';
    const message = [
      'Continue the same circuit-design conversation from the complete active CircuitSpec supplied in currentSpec. Edit that circuit; do not restart from the original request or silently discard unrelated parts.',
      `Original request: ${session.originalRequest}`,
      `Original design goals: ${JSON.stringify(activeBrief)}`,
      `Exact CircuitDraw structural and topology report for the active spec: ${JSON.stringify(validation)}`,
      continuation?.request
        ? `User-requested next edit: ${continuation.request.message.trim()}`
        : '',
      visualContext,
      'Address blocking CircuitDraw findings. Treat warnings and visual findings as advisory. Return a complete CircuitSpec as a staged candidate for review; do not apply it. Do not claim electrical simulation, electrical correctness, ratings, or safety certification.',
    ].filter(Boolean).join('\n\n');
    const history = saved.messages.slice(-8).map(({ role, content }) => ({
      role,
      content: content.length <= 3000
        ? content
        : `${content.slice(0, 1450)}\n[Middle of long message omitted]\n${content.slice(-1450)}`,
    }));
    const request: CircuitBuildChatInput = {
      message,
      mode: 'build',
      currentSpec: activeSpec,
      history,
      brief: activeBrief,
    };
    const sessionIdAtStart = activeSessionId;
    const abortController = new AbortController();
    reviewLoopAbortControllerRef.current = abortController;
    const latestResponseRef: { current: CircuitBuildChatResponse | null } = { current: null };
    setReviewLoopError('');
    if (continuingAppliedReview) setPlaygroundBuildError('');
    setReviewContinuationPending(true);
    setRequestCycleActive(true);
    if (!continuation?.userMessageAlreadySaved) {
      setSaved((current) => ({
        ...current,
        messages: [
          ...current.messages,
          newMessage(
            'user',
            session.visionReview
              ? 'Continue the current circuit using its CircuitDraw report and visual review.'
              : 'Continue the current circuit using its CircuitDraw report.',
          ),
        ].slice(-60),
      }));
    }

    const prepareResponse = (response: CircuitBuildChatResponse) => {
      const prepared = materializeProposalTopology(
        enforceBuilderResponseMode(response, 'build'),
      );
      const candidate = prepared.proposal?.spec;
      if (!candidate || !window.CircuitDraw) return prepared;
      const beforeConnectivity = getConnectivitySignature(candidate, true);
      const autoFixed = window.CircuitDraw.autoFix(candidate);
      const afterConnectivity = getConnectivitySignature(autoFixed.spec, true);
      if (
        autoFixed.changes.length &&
        !hasStablePinConnectivitySignature(beforeConnectivity, afterConnectivity)
      ) return prepared;
      return autoFixed.changes.length
        ? {
            ...prepared,
            proposal: {
              ...prepared.proposal!,
              spec: preserveTopologyMaterializationErrors(candidate, autoFixed.spec),
            },
          }
        : prepared;
    };

    const saveAssistantResponse = (response: CircuitBuildChatResponse | null) => {
      const nextBrief = response?.brief ?? activeBrief ?? session.designBrief;
      setSaved((current) => ({
        ...current,
        ...(continuingAppliedReview ? { standbyBuildWork: null } : {}),
        brief: mergeBriefPreservingManualEdits(current.aiBrief, current.brief, nextBrief),
        aiBrief: nextBrief,
        ...(response
          ? {
              messages: [
                ...current.messages,
                newMessage('assistant', response.answer, response.suggestedActions),
              ].slice(-60),
            }
          : {}),
      }));
    };

    try {
      const result = await runCircuitBuildAttempts({
        initialRequest: request,
        send: (workingRequest) => chatWithCircuitBuilder(workingRequest, {
          signal: abortController.signal,
        }),
        getProposal: (response) => response.proposal?.spec ?? null,
        prepareResponse,
        inspectProposal: (candidate, response) =>
          inspectProposal(
            candidate,
            asCircuitTopology(response.proposal?.topology),
            'ai-build',
          ),
        getConnectivitySignature: (candidate) =>
          getConnectivitySignature(candidate as CircuitSpec, true),
        makeRepairRequest: (response, findings) =>
          buildRepairRequest(
            request,
            session.designBrief,
            findings,
            response.proposal?.spec ?? activeSpec,
          ),
        makeOutputRepairRequest: buildOutputRepairRequest,
        autoRetryEnabled: false,
        signal: abortController.signal,
        onResponse: (response) => {
          latestResponseRef.current = response;
        },
      });
      void queryClient.invalidateQueries({ queryKey: getGetAiUsageQueryKey() });
      if (activeSessionIdRef.current !== sessionIdAtStart) return;
      saveAssistantResponse(result.response);
      const candidate = result.response.proposal;
      const inspection = result.proposalInspection;
      if (!candidate || !inspection) {
        const message =
          'Gemini did not return an updated CircuitSpec. Your active spec and reports are unchanged; you can retry or continue in Chat.';
        setReviewLoopError(message);
        if (continuingAppliedReview) setPlaygroundBuildError(message);
        if (continuation?.draftRevisionAtStart !== undefined && continuation.request) {
          composerRef.current?.clearDraftIfUnchanged(
            continuation.draftRevisionAtStart,
            continuation.request.message,
          );
        }
        return;
      }
      if (continuingAppliedReview) setPlaygroundBuildError('');
      if (continuation?.draftRevisionAtStart !== undefined && continuation.request) {
        composerRef.current?.clearDraftIfUnchanged(
          continuation.draftRevisionAtStart,
          continuation.request.message,
        );
      }
      const validationResult = inspection.validation;
      setProposal(candidate);
      setProposalValidation(validationResult);
      setProposalSvg(inspection.svg);
      setProposalError('');
      setProposalRepairLesson(null);
      setReviewSession({
        ...session,
        designBrief: result.response.brief ?? session.designBrief,
        phase: validationResult.errors.length ? 'findings' : 'preview',
        validation: validationResult,
        visionReview: undefined,
        visionModel: undefined,
        visionError: undefined,
        workbenchBaseFingerprint: getCircuitSpecFingerprint(activeSpec),
      });
      setRepairStatus('staged');
      if (continuingAppliedReview) onTaskComplete('build');
    } catch (error) {
      if (activeSessionIdRef.current !== sessionIdAtStart) return;
      if (abortController.signal.aborted) {
        const message = 'Review stopped. The active CircuitSpec and latest reports are preserved.';
        setReviewLoopError(message);
        if (continuingAppliedReview) setPlaygroundBuildError(message);
        return;
      }
      const rejectedSpec = error instanceof CircuitBuildAttemptError
        ? asCircuitSpec(error.rejectedProposal)
        : null;
      if (rejectedSpec && error instanceof CircuitBuildAttemptError) {
        const latestResponse = latestResponseRef.current;
        const inspection = inspectProposal(
          rejectedSpec,
          asCircuitTopology(latestResponse?.proposal?.topology),
          'ai-build',
        );
        const validationResult: ValidationReport = {
          ...inspection.validation,
          errors: [...new Set([
            ...inspection.validation.errors,
            ...error.validationFindings,
          ])],
          warnings: [...new Set([
            ...inspection.validation.warnings,
            ...error.validationWarnings,
          ])],
        };
        saveAssistantResponse(latestResponse);
        setProposal({
          summary: latestResponse?.proposal?.summary ?? `${rejectedSpec.title} · structural review`,
          spec: rejectedSpec,
          ...(latestResponse?.proposal?.topology
            ? { topology: latestResponse.proposal.topology }
            : {}),
        });
        setProposalValidation(validationResult);
        setProposalSvg('');
        setProposalError('');
        setProposalRepairLesson(null);
        setReviewSession({
          ...session,
          designBrief: latestResponse?.brief ?? session.designBrief,
          phase: 'findings',
          validation: validationResult,
          visionReview: undefined,
          visionModel: undefined,
          visionError: undefined,
          workbenchBaseFingerprint: getCircuitSpecFingerprint(activeSpec),
        });
        setRepairStatus('staged');
        if (continuingAppliedReview) {
          if (continuation?.draftRevisionAtStart !== undefined && continuation.request) {
            composerRef.current?.clearDraftIfUnchanged(
              continuation.draftRevisionAtStart,
              continuation.request.message,
            );
          }
          setPlaygroundBuildError('');
          onTaskComplete('build');
        }
        return;
      }
      void queryClient.invalidateQueries({ queryKey: getGetAiUsageQueryKey() });
      const cause = error instanceof CircuitBuildAttemptError ? error.cause : error;
      const message =
        cause instanceof Error
          ? cause.message
          : 'Gemini could not continue this circuit. Your spec and reports remain available; try again.';
      setReviewLoopError(message);
      if (continuingAppliedReview) setPlaygroundBuildError(message);
    } finally {
      if (reviewLoopAbortControllerRef.current === abortController) {
        reviewLoopAbortControllerRef.current = null;
      }
      setReviewContinuationPending(false);
      setRequestCycleActive(false);
    }
  };

  const createReviewImage = async () => {
    if (!proposalSvg || !reviewSession || reviewContinuationPending || visionReviewPending) return;
    setReviewImageError('');
    setReviewLoopError('');
    try {
      setReviewImageDataUrl(await createCircuitReviewImage(proposalSvg));
    } catch (error) {
      setReviewImageError(
        error instanceof Error ? error.message : 'The circuit image could not be created.',
      );
    }
  };

  const submitVisionReview = async () => {
    const activeProposal = proposal;
    const session = reviewSession;
    if (
      !activeProposal ||
      !session ||
      !reviewImageDataUrl ||
      reviewContinuationPending ||
      visionReviewPending
    ) return;

    const compactElements = activeProposal.spec.elements.map((element) => {
      const record = element as unknown as Record<string, unknown>;
      return Object.fromEntries(
        ['type', 'id', 'reference', 'ref', 'value', 'x', 'y', 'rotation', 'symbolId', 'unit', 'from', 'to', 'points']
          .flatMap((key) => key in record ? [[key, record[key]]] : []),
      );
    });
    const context = [
      `Original request: ${session.originalRequest.slice(0, 1500)}`,
      `Design goals: ${JSON.stringify(session.designBrief).slice(0, 4500)}`,
      `CircuitSpec title: ${activeProposal.spec.title}`,
      `CircuitSpec elements: ${JSON.stringify(compactElements).slice(0, 5500)}`,
    ].join('\n\n').slice(0, 12_000);
    const abortController = new AbortController();
    visionReviewAbortControllerRef.current = abortController;
    const sessionIdAtStart = activeSessionId;
    setVisionReviewPending(true);
    setReviewImageError('');
    updateReviewSession({ visionError: undefined });
    try {
      const result: CircuitVisionReviewResponse = await visionReviewMutation.mutateAsync({
        data: { image: reviewImageDataUrl, context },
      });
      if (activeSessionIdRef.current !== sessionIdAtStart) return;
      updateReviewSession({
        phase: 'visual-review',
        visionReview: result.review,
        visionModel: result.model,
        visionError: undefined,
      });
    } catch (error) {
      if (activeSessionIdRef.current !== sessionIdAtStart) return;
      const message = abortController.signal.aborted
        ? 'Image review stopped. The active CircuitSpec and latest report are preserved.'
        : error instanceof Error
          ? error.message
          : 'Groq could not review this image. The circuit and reports are unchanged; try again.';
      setReviewImageError(message);
      if (!abortController.signal.aborted) updateReviewSession({ visionError: message.slice(0, 1000) });
    } finally {
      if (visionReviewAbortControllerRef.current === abortController) {
        visionReviewAbortControllerRef.current = null;
      }
      setVisionReviewPending(false);
    }
  };

  const stopCircuitReview = () => {
    reviewLoopAbortControllerRef.current?.abort();
    visionReviewAbortControllerRef.current?.abort();
  };

  const submitExternalCircuitFix = async (
    draftValue = externalFixDraft,
    learnBeforeApply = false,
  ) => {
    if (
      !externalFixContext ||
      !showExternalFixPaste ||
      !draftValue.trim() ||
      proposal ||
      externalFixValidationPending ||
      externalFixValidationRef.current ||
      requestCycleActive ||
      chatMutation.isPending
    ) return;

    setExternalFixFeedback('');
    let candidate: ReturnType<typeof buildExternalCircuitFixProposal>;
    try {
      candidate = buildExternalCircuitFixProposal(
        externalFixContext.rejectedSpec,
        draftValue,
      );
    } catch (error) {
      setExternalFixFeedback(
        error instanceof Error ? error.message : 'The pasted CircuitSpec could not be read.',
      );
      return;
    }
    if (!window.CircuitDraw) {
      setExternalFixFeedback('Drawing checks are not ready yet. Try staging the correction again in a moment.');
      return;
    }

    const sessionIdAtStart = activeSessionId;
    const contextKeyAtStart = externalFixContextKey;
    externalFixValidationRef.current = true;
    setExternalFixValidationPending(true);
    try {
      const correctedSpec = await hydrateExternalCircuitFixSymbols(
        candidate.spec,
        (symbolId) => getCircuitSymbolData({ symbolId }),
      );
      if (
        activeSessionIdRef.current !== sessionIdAtStart ||
        externalFixContextKeyRef.current !== contextKeyAtStart ||
        (learnBeforeApply && externalFixDraftRef.current.trim() !== draftValue.trim())
      ) return;
      const inspection = inspectProposal(correctedSpec, undefined, 'user-authored');
      const lessonFindings = getExternalCircuitFixLessonFindings(externalFixContext);
      setProposal({
        summary: candidate.summary,
        spec: correctedSpec,
      });
      setProposalValidation(inspection.validation);
      setProposalSvg(inspection.svg);
      setProposalError('');
      setReviewSession(null);
      setLayoutRepairNotice('');
      setProposalQualityReview({
        kind: 'skipped',
        reason: inspection.validation.errors.length
          ? 'blocking-findings'
          : 'external-correction',
      });
      const repairLesson = !candidate.diff.hasElementChanges
        ? null
        : {
            beforeSpec: externalFixContext.rejectedSpec,
            afterSpec: correctedSpec,
            findings: lessonFindings,
            context: 'Applied external CircuitSpec correction.',
            content: null,
          };
      setProposalRepairLesson(
        repairLesson,
      );
      if (learnBeforeApply && repairLesson) {
        void saveRepairLesson(repairLesson).then((saved) => {
          if (saved) setProposalRepairLesson(null);
        });
      }
      updateRepairState({ repairDiagnostics: [], retryAttempt: 0, retryKind: undefined });
    } catch (error) {
      if (
        activeSessionIdRef.current === sessionIdAtStart &&
        externalFixContextKeyRef.current === contextKeyAtStart
      ) {
        setExternalFixFeedback(
          error instanceof Error
            ? error.message
            : 'The pasted correction could not be prepared for validation.',
        );
      }
    } finally {
      externalFixValidationRef.current = false;
      setExternalFixValidationPending(false);
    }
  };

  const runRequest = async (
    request: CircuitBuildChatInput,
    draftRevisionAtStart: number,
    protectedElementsBaseSpec?: NonNullable<CircuitBuildChatInput['currentSpec']>,
    preserveRejectedProposal = false,
    rememberForRetry = true,
    repairLessonSeed?: RepairLessonEvidence,
    preservedRejectedProposalOverride?: CircuitBuildChatInput['currentSpec'],
    allowConnectivityChange = false,
    manuallyStartedBuild = false,
  ) => {
    if (playgroundBuildPending) return;
    const safeRequest = normalizeCircuitBuildRequest(request);
    if (safeRequest.mode === 'build' && mode !== 'build' && !manuallyStartedBuild) {
      const standbyBuildWork: StandbyBuildWork = {
        request: safeRequest,
        ...(protectedElementsBaseSpec ? { protectedElementsBaseSpec } : {}),
        preserveRejectedProposal,
        rememberForRetry,
        ...(repairLessonSeed ? { repairLessonSeed } : {}),
        ...(preservedRejectedProposalOverride
          ? { preservedRejectedProposalOverride }
          : {}),
        allowConnectivityChange,
      };
      setSaved((current) => ({
        ...current,
        standbyBuildWork,
        messages: [
          ...current.messages,
          newMessage('assistant', BUILD_MODE_STANDBY_MESSAGE, undefined, {
            buildApprovalRequest: true,
          }),
        ].slice(-60),
      }));
      return;
    }
    stopRepairAfterAttemptRef.current = false;
    setRepairStopRequested(false);
    setRepairStopAvailable(Boolean(preserveRejectedProposal || protectedElementsBaseSpec));
    if (rememberForRetry) setLastRequest(safeRequest);
    if (preserveRejectedProposal && preservedRejectedProposalOverride) {
      setRejectedProposalSpec(preservedRejectedProposalOverride);
      setRejectedProposalSvg(renderRejectedProposalPreview(preservedRejectedProposalOverride));
    }
    setLastProtectedElementsBaseSpec(protectedElementsBaseSpec ?? null);
    if (!preserveRejectedProposal) setRetryFeedback(null);
    setRepairDiagnostics([]);
    setProposalRepairLesson(null);
    setRepairLessonNotice(null);
    rejectedProposalReviewSignatureRef.current = null;
    clearProposalQualityReview();
    if (!preserveRejectedProposal) {
      setRejectedProposalSpec(null);
      setRejectedProposalSvg('');
    }
    setRejectedSpecCopyState('idle');
    setRetryAttempt(0);
    setRetryKind(null);
    setRepairStatus('running');
    setRequestCycleActive(true);
    chatMutation.reset();
    const abortController = new AbortController();
    buildAbortControllerRef.current = abortController;
    let latestBrief = safeRequest.brief ?? emptyBrief();
    const latestBuildResponseRef: { current: CircuitBuildChatResponse | null } = { current: null };
    try {
      const {
        response: rawResponse,
        proposalInspection,
        request: completedRequest,
        repairDiagnostics: completedRepairDiagnostics,
        repairLessonContext,
      } = await runCircuitBuildAttempts({
        initialRequest: safeRequest,
        allowConnectivityChange,
        autoRetryEnabled,
        signal: abortController.signal,
        send: (workingRequest) => chatMutation.mutateAsync({ data: workingRequest }),
        getProposal: (result) => result.proposal?.spec ?? null,
        prepareResponse: (result) => {
          const authorizedResult = enforceBuilderResponseMode(result, safeRequest.mode);
          const topologyResult = materializeProposalTopology(authorizedResult);
          if (!topologyResult.proposal?.spec || !window.CircuitDraw) return topologyResult;
          const beforeConnectivity = getConnectivitySignature(topologyResult.proposal.spec, true);
          const autoFixed = window.CircuitDraw.autoFix(topologyResult.proposal.spec);
          const afterConnectivity = getConnectivitySignature(autoFixed.spec, true);
          if (
            autoFixed.changes.length &&
            !hasStablePinConnectivitySignature(beforeConnectivity, afterConnectivity)
          ) return topologyResult;
          return autoFixed.changes.length
            ? {
                ...topologyResult,
                proposal: {
                  ...topologyResult.proposal,
                  spec: preserveTopologyMaterializationErrors(
                    topologyResult.proposal.spec,
                    autoFixed.spec,
                  ),
                },
              }
            : topologyResult;
        },
        inspectProposal: (candidate, response) =>
          inspectProposal(candidate, response.proposal?.topology, 'ai-build'),
        getConnectivitySignature: (candidate) =>
          getConnectivitySignature(candidate as CircuitSpec, true),
        initialProtectedSpec: protectedElementsBaseSpec ?? undefined,
        getProtectedCircuitSignature: (spec) =>
          getProtectedCircuitSignature(spec as NonNullable<CircuitBuildChatInput['currentSpec']>),
        getProtectedCircuitChanges: (baseline, candidate) =>
          getProtectedCircuitChanges(
            baseline as NonNullable<CircuitBuildChatInput['currentSpec']>,
            candidate as NonNullable<CircuitBuildChatInput['currentSpec']>,
          ),
        restoreProtectedSpec: (result, baseline) => {
          if (!result.proposal?.spec) return result;
          return {
            ...result,
            proposal: {
              ...result.proposal,
              spec: restoreProtectedNonWireElements(
                baseline as NonNullable<CircuitBuildChatInput['currentSpec']>,
                result.proposal.spec,
              ),
            },
          };
        },
        makeRepairRequest: (result, findings) =>
          keepRejectedTopologyInRepairContext(
            buildRepairRequest(
              safeRequest,
              latestBrief,
              findings,
              result.proposal?.spec ?? request.currentSpec,
            ),
            result.proposal?.topology,
          ),
        makeOutputRepairRequest: buildOutputRepairRequest,
        onResponse: (result) => {
          latestBrief = result.brief ?? latestBrief;
          latestBuildResponseRef.current = result;
        },
        onRetry: (attempt, kind) => {
          setRetryAttempt(attempt);
          setRetryKind(kind);
          if (kind === 'repair') setRepairStopAvailable(true);
        },
        shouldStopRepair: () => stopRepairAfterAttemptRef.current,
      });
        const response = enforceBuilderResponseMode(rawResponse, safeRequest.mode);
        const nextMode = response.nextMode ?? completedRequest.mode;
        const nextBrief = response.brief ?? latestBrief;
        latestBrief = nextBrief;
        const hasStagedRepair = nextMode === 'build' &&
          !!response.proposal &&
          !!proposalInspection;

        const previousMessage = saved.messages.at(-1);
        const approvalWasPending =
          previousMessage?.role === 'assistant' &&
          previousMessage.buildApprovalRequest === true;
        const preserveStandbyForApprovalReply =
          approvalWasPending && isShortBuildApprovalReply(safeRequest.message);
        const declinedStandbyRequest =
          approvalWasPending &&
          isBuildApprovalDeclined(safeRequest.message);
        if (hasStagedRepair || !preserveRejectedProposal) {
          setRetryFeedback(null);
        } else {
          const preservedSpec = asCircuitSpec(preservedRejectedProposalOverride) ??
            asCircuitSpec(rejectedProposalSpec);
          if (preservedSpec) {
            setRejectedProposalSpec(preservedSpec);
            setRejectedProposalSvg(renderRejectedProposalPreview(preservedSpec));
          }
          setRetryFeedback({
            message: 'Studio answered without returning a repaired circuit proposal. The existing draft and your repair reference are still available; clarify the request or continue the repair.',
            canRetryManually: true,
            ...(retryFeedback?.validationFindings?.length
              ? { validationFindings: retryFeedback.validationFindings }
              : {}),
            ...(retryFeedback?.validationWarnings?.length
              ? { validationWarnings: retryFeedback.validationWarnings }
              : {}),
          });
        }
        setSaved((current) => ({
          ...current,
          brief: mergeBriefPreservingManualEdits(current.aiBrief, current.brief, nextBrief),
          aiBrief: nextBrief,
          standbyBuildWork: response.buildApprovalRequested
            ? preserveStandbyForApprovalReply
              ? current.standbyBuildWork ??
                getLegacyStandbyBuildWork(saved.messages, currentSpec, current.brief)
              : {
                  request: normalizeCircuitBuildRequest({
                    ...safeRequest,
                    mode: 'build',
                    brief: nextBrief,
                  }),
                }
            : declinedStandbyRequest
              ? null
              : current.standbyBuildWork,
          messages: [
            ...current.messages,
            newMessage(
              'assistant',
              response.answer,
              response.suggestedActions,
              { buildApprovalRequest: response.buildApprovalRequested },
            ),
          ].slice(-60),
        }));
        if (hasStagedRepair || !preserveRejectedProposal) {
          setRejectedProposalSpec(null);
          setRejectedProposalSvg('');
        }
        setRepairDiagnostics(completedRepairDiagnostics);
        setRepairStatus(hasStagedRepair ? 'staged' : preserveRejectedProposal ? 'rejected' : 'idle');
        if (nextMode === 'build' && response.proposal && proposalInspection) {
          setProposal(response.proposal);
          setProposalError('');
          setProposalValidation(proposalInspection.validation);
          setProposalSvg(proposalInspection.svg);
          setReviewSession({
            originalRequest: safeRequest.message.slice(0, 3000),
            designBrief: nextBrief,
            phase: 'ready',
            validation: proposalInspection.validation,
            workbenchBaseFingerprint: getCircuitSpecFingerprint(safeRequest.currentSpec),
          });
          const automaticSeed = repairLessonContext
            ? {
                beforeSpec: asCircuitSpec(repairLessonContext.rejectedProposal),
                findings: repairLessonContext.validationFindings,
                context: safeRequest.message,
              }
            : null;
          const lessonSeed = repairLessonSeed ?? (
            automaticSeed?.beforeSpec
              ? {
                  beforeSpec: automaticSeed.beforeSpec,
                  findings: automaticSeed.findings,
                  context: automaticSeed.context,
                }
              : null
          );
          setProposalRepairLesson(
            lessonSeed && lessonSeed.findings.length
              ? {
                  ...lessonSeed,
                  afterSpec: response.proposal.spec,
                  content: response.repairLesson?.trim() || null,
                  context: (lessonSeed.context ?? safeRequest.message).slice(0, 1600),
                }
              : null,
          );
        } else {
          setProposalRepairLesson(null);
        }
        void queryClient.invalidateQueries({ queryKey: getGetAiUsageQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getListCircuitBuilderMemoriesQueryKey() });
        onTaskComplete(nextMode);
    } catch (error) {
      if (abortController.signal.aborted) {
        setRepairStatus(preserveRejectedProposal ? 'rejected' : 'idle');
        return;
      }
      setSaved((current) => ({
        ...current,
        brief: mergeBriefPreservingManualEdits(current.aiBrief, current.brief, latestBrief),
        aiBrief: latestBrief,
      }));
      if (error instanceof CircuitBuildAttemptError) {
        const latestBuildResponse = latestBuildResponseRef.current;
        const rejectedSpec = asCircuitSpec(error.rejectedProposal) ??
          (preserveRejectedProposal
            ? asCircuitSpec(preservedRejectedProposalOverride) ?? rejectedProposalSpec
            : null);
        if (
          rejectedSpec &&
          error.failureKind === 'validation' &&
          !error.stoppedByUser &&
          safeRequest.mode === 'build' &&
          !preserveRejectedProposal
        ) {
          const inspection = inspectProposal(
            rejectedSpec,
            asCircuitTopology(latestBuildResponse?.proposal?.topology),
            'ai-build',
          );
          const validation: ValidationReport = {
            ...inspection.validation,
            errors: [...new Set([
              ...inspection.validation.errors,
              ...error.validationFindings,
            ])],
            warnings: [...new Set([
              ...inspection.validation.warnings,
              ...error.validationWarnings,
            ])],
          };
          const stagedProposal = {
            summary: latestBuildResponse?.proposal?.summary ?? `${rejectedSpec.title} · structural review`,
            spec: rejectedSpec,
            ...(latestBuildResponse?.proposal?.topology
              ? { topology: latestBuildResponse.proposal.topology }
              : {}),
          };
          setProposal(stagedProposal);
          setProposalValidation(validation);
          setProposalSvg('');
          setProposalError('');
          setReviewSession({
            originalRequest: safeRequest.message.slice(0, 3000),
            designBrief: latestBrief,
            phase: 'findings',
            validation,
            workbenchBaseFingerprint: getCircuitSpecFingerprint(safeRequest.currentSpec),
          });
          setRejectedProposalSpec(null);
          setRejectedProposalSvg('');
          setProposalRepairLesson(null);
          setRepairDiagnostics(error.repairDiagnostics);
          setRetryFeedback(null);
          setRepairStatus('staged');
          setSaved((current) => ({
            ...current,
            brief: mergeBriefPreservingManualEdits(current.aiBrief, current.brief, latestBrief),
            aiBrief: latestBrief,
            ...(latestBuildResponse
              ? {
                  messages: [
                    ...current.messages,
                    newMessage('assistant', latestBuildResponse.answer),
                  ].slice(-60),
                }
              : {}),
          }));
          void queryClient.invalidateQueries({ queryKey: getGetAiUsageQueryKey() });
          onTaskComplete('build');
          return;
        }
        setRejectedProposalSpec(rejectedSpec);
        setRejectedProposalSvg(renderRejectedProposalPreview(rejectedSpec));
        setRepairDiagnostics(error.repairDiagnostics);
        const validationFindings = error.validationFindings.length
          ? error.validationFindings
          : preserveRejectedProposal ? retryFeedback?.validationFindings ?? [] : [];
        const validationWarnings = error.validationWarnings.length
          ? error.validationWarnings
          : preserveRejectedProposal ? retryFeedback?.validationWarnings ?? [] : [];
        const causeMessage = error.cause instanceof Error
          ? error.cause.message
          : 'The request did not go through. Your message is still here.';
        let message: string;
        if (error.failureKind === 'validation') {
          message = error.validationFindings.length
            ? formatValidationFailure(error.repairAttemptCount)
            : 'The proposal could not be checked. Your message is still here.';
        } else if (error.failureKind === 'output') {
          const compatibilityMessage = error.cause instanceof Error
            ? error.cause.message
            : '';
          message = /unsupported circuit element type:|element is missing required properties:/i.test(compatibilityMessage)
            ? `${compatibilityMessage} Your message and notes are unchanged; you can retry or choose a supported component.`
            : 'The assistant response still did not match Circuit Studio’s required format. Your message and notes are unchanged; you can retry or simplify the request.';
        } else {
          message = error.retryCount > 0
            ? `The request failed after ${error.retryCount} automatic retr${error.retryCount === 1 ? 'y' : 'ies'}. ${causeMessage}`
            : causeMessage;
        }
        if (error.stoppedByUser) {
          message = rejectedSpec
            ? 'Repair stopped after the current attempt. The latest proposal and its findings are available below; you can continue the repair manually.'
            : 'Repair stopped after the current attempt. Your existing circuit and repair reference are still available.';
        }
        if (preserveRejectedProposal && rejectedSpec && error.failureKind !== 'validation') {
          message = `${message} The previous proposal is preserved below for another repair attempt.`;
        }
        setRetryFeedback({
          message,
          canRetryManually: error.canRetryManually,
          ...(validationFindings.length ? { validationFindings } : {}),
          ...(validationWarnings.length ? { validationWarnings } : {}),
        });
      } else {
        setRepairDiagnostics([]);
        if (!preserveRejectedProposal) {
          setRejectedProposalSpec(null);
          setRejectedProposalSvg('');
        }
        setRetryFeedback({
          message: `${error instanceof Error ? error.message : 'The request did not go through. Your message is still here.'}${preserveRejectedProposal ? ' The previous proposal remains available for another repair attempt.' : ''}`,
          canRetryManually: true,
          ...(preserveRejectedProposal && retryFeedback?.validationFindings?.length
            ? { validationFindings: retryFeedback.validationFindings }
            : {}),
          ...(preserveRejectedProposal && retryFeedback?.validationWarnings?.length
            ? { validationWarnings: retryFeedback.validationWarnings }
            : {}),
        });
      }
      setRepairStatus('rejected');
    } finally {
      if (!abortController.signal.aborted) {
        composerRef.current?.clearDraftIfUnchanged(draftRevisionAtStart, safeRequest.message);
      }
      if (buildAbortControllerRef.current === abortController) {
        buildAbortControllerRef.current = null;
      }
      setRequestCycleActive(false);
      setRepairStopAvailable(false);
      setRepairStopRequested(false);
      stopRepairAfterAttemptRef.current = false;
      setRetryAttempt(0);
      setRetryKind(null);
      setIsStoppingWork(false);
    }
  };

  const handleSubmitMessage = async (content: string, draftRevisionAtStart: number) => {
    const normalizedContent = content.trim();
    if (!normalizedContent || briefEditing || hasUnappliedJsonEdits) return;
    if (chatMutation.isPending || requestCycleActive || playgroundBuildPending) return;
    const intent = getLocalBuilderModeIntent(normalizedContent);
    if (proposal && intent !== 'chat') return;
    if (intent === 'chat') {
      const userMessage = newMessage('user', normalizedContent);
      const assistantMessage = newMessage('assistant', 'Chat mode is on. We can clarify the idea without changing the schematic.');
      composerRef.current?.clearDraftIfUnchanged(draftRevisionAtStart, normalizedContent);
      setMode('chat');
      setSaved((current) => ({
        ...current,
        messages: [...current.messages, userMessage, assistantMessage].slice(-60),
      }));
      return;
    }

    const requestMode = mode;
    const history = saved.messages
      .slice(-8)
      .map(({ role, content: messageContent }) => ({ role, content: messageContent }));
    const request = normalizeCircuitBuildRequest({
      message: normalizedContent,
      mode: requestMode,
      currentSpec,
      history,
      brief: saved.brief,
    });
    const userMessage = newMessage('user', normalizedContent);
    setSaved((current) => ({
      ...current,
      ...(requestMode === 'build'
        ? { standbyBuildWork: { request } }
        : {}),
      messages: [...current.messages, userMessage].slice(-60),
    }));

    if (requestMode === 'build') {
      // Keep Gemini-backed Playground builds separate from the legacy Studio
      // repair flow for new sessions. An applied review session stays on its
      // existing Gemini thread for follow-up edits.
      clearProposalQualityReview();
      const standby: StandbyBuildWork = { request };
      setPlaygroundBuildError('');
      if (canContinueAppliedReview) {
        void submitReviewReport({
          request,
          userMessageAlreadySaved: true,
          draftRevisionAtStart,
        });
        return;
      }
      composerRef.current?.clearDraftIfUnchanged(draftRevisionAtStart, normalizedContent);
      void sendStandbyBuildToPlayground(standby);
      return;
    }

    await runRequest(request, draftRevisionAtStart);
  };

  const retryRequest = async () => {
    if (!lastRequest || chatMutation.isPending || requestCycleActive || playgroundBuildPending) return;
    if (rejectedProposalSpec && proposalQualityReview.kind !== 'ready') return;
    const findings = retryFeedback?.validationFindings ?? [];
    const continuingRejectedProposal = !!rejectedProposalSpec && findings.length > 0;
    const request = includeProposalReviewGuidance(buildManualRetryRequest(
      lastRequest,
      saved.brief,
      rejectedProposalSpec,
      findings,
    ), proposalQualityReview.kind === 'ready' ? proposalQualityReview.review : null);
    await runRequest(
      request,
      composerRef.current?.getDraftRevision() ?? 0,
      lastProtectedElementsBaseSpec ?? (continuingRejectedProposal ? rejectedProposalSpec : undefined) ?? undefined,
      continuingRejectedProposal,
      false,
    );
  };

  const runRecoveryRetry = async () => {
    if (!lastRequest || chatMutation.isPending || requestCycleActive || playgroundBuildPending) return;
    if (rejectedProposalSpec && proposalQualityReview.kind !== 'ready') return;
    const findings = retryFeedback?.validationFindings ?? [];
    const rejectedSpec = asCircuitSpec(rejectedProposalSpec);
    const recoveryKind = getRetryRecoveryKind(
      repairDiagnostics,
      findings,
      rejectedProposalSpec,
    );
    if (!rejectedSpec || !recoveryKind) return;

    const repairLessonSeed = rejectedSpec && findings.length
      ? {
          beforeSpec: rejectedSpec,
          findings,
          context: (() => {
            const attemptedRepairs = repairDiagnostics.reduce(
              (maximum, diagnostic) => Math.max(maximum, diagnostic.attempt),
              0,
            );
            return recoveryKind === 'rewire'
              ? `After ${attemptedRepairs} automatic repair attempts, the circuit wiring was rebuilt while preserving its components.`
              : `A new circuit proposal was created after ${attemptedRepairs} automatic repair attempts could not resolve component or specification errors.`;
          })(),
        }
      : undefined;
    const recoveryRequest = recoveryKind === 'rewire'
      ? buildWireRebuildRequest(lastRequest, saved.brief, rejectedSpec, findings)
      : buildWholeCircuitRetryRequest(lastRequest, saved.brief);
    const request = includeProposalReviewGuidance(
      recoveryRequest,
      proposalQualityReview.kind === 'ready' ? proposalQualityReview.review : null,
    );
    const protectedBaseline = recoveryKind === 'rewire'
      ? asCircuitSpec(request.currentSpec)
      : null;

    await runRequest(
      request,
      composerRef.current?.getDraftRevision() ?? 0,
      protectedBaseline ?? undefined,
      recoveryKind === 'rewire',
      true,
      repairLessonSeed,
      undefined,
      recoveryKind === 'rewire',
    );
  };

  const repairCurrentDraft = () => {
    if (
      !canRepairCurrentDraft ||
      !validationFindings.length ||
      !currentSpec ||
      hasUnappliedJsonEdits ||
      proposal ||
      chatMutation.isPending ||
      requestCycleActive ||
      playgroundBuildPending ||
      briefEditing ||
      (rejectedProposalSpec && proposalQualityReview.kind !== 'ready')
    ) return;

    const message = [
      'Repair the current workbench draft using the CircuitDraw validation findings below.',
      'Preserve every existing component, value, label, orientation, and position exactly. Repair the wiring only, unless a finding explicitly requires otherwise.',
      'Return a complete corrected proposal and do not claim that structural validation proves electrical correctness or safety.',
      '',
      'Validator findings:',
      ...validationFindings.map((finding) => `- ${finding}`),
    ].join('\n');
    const history = saved.messages
      .slice(-8)
      .map(({ role, content }) => ({ role, content }));
    const userMessage = newMessage('user', message);
    setSaved((current) => ({
      ...current,
      messages: [...current.messages, userMessage].slice(-60),
    }));
    const request = includeProposalReviewGuidance({
      message,
      mode: 'build',
      currentSpec,
      history,
      brief: saved.brief,
    }, proposalQualityReview.kind === 'ready' ? proposalQualityReview.review : null);
    void runRequest(request, composerRef.current?.getDraftRevision() ?? 0, currentSpec);
  };

  useEffect(() => {
    const request = jsonRepairRequest;
    if (
      !request ||
      handledJsonRepairRequestRef.current === request.id ||
      proposal ||
      chatMutation.isPending ||
      requestCycleActive ||
      playgroundBuildPending
    ) return;

    handledJsonRepairRequestRef.current = request.id;
    const validationContext = request.validationFindings?.length
      ? `CircuitDraw found these structural issues:\n${request.validationFindings.map((finding) => `- ${finding}`).join('\n')}`
      : `JSON parse or shape issue: ${request.parseError}`;
    const messagePrefix = [
      'The user edited the CircuitSpec JSON directly and clicked Apply edit for help.',
      'Use the raw edit to understand the intended changes. Preserve clear intent, repair the CircuitSpec when possible, and do not discard the requested changes just because the JSON is malformed.',
      'If the intended circuit behavior cannot be inferred without guessing, ask one focused clarification instead of inventing behavior.',
      'Return a complete corrected CircuitSpec as a staged proposal. Do not claim that drawing validation proves electrical correctness or safety.',
      '',
      validationContext.slice(0, 1200),
      '',
      'User-edited CircuitSpec JSON:',
      '```json',
    ].join('\n');
    const closingFence = '\n```';
    const rawJsonBudget = Math.max(0, 5900 - messagePrefix.length - closingFence.length);
    const rawJsonContext = request.rawJson.length <= rawJsonBudget
      ? request.rawJson
      : `${request.rawJson.slice(0, Math.max(0, rawJsonBudget - 54))}\n[Remaining JSON omitted to fit the builder request.]`;
    const message = `${messagePrefix}\n${rawJsonContext}${closingFence}`;
    const history = saved.messages
      .slice(-8)
      .map(({ role, content }) => ({ role, content }));
    const userMessage = newMessage('user', message);
    setSaved((current) => ({
      ...current,
      messages: [...current.messages, userMessage].slice(-60),
    }));

    void runRequest({
      message,
      mode: 'build',
      currentSpec: request.baseSpec,
      history,
      brief: saved.brief,
    }, composerRef.current?.getDraftRevision() ?? 0).finally(() => {
      onJsonRepairRequestHandled(request.id);
    });
  }, [
    jsonRepairRequest,
    proposal,
    chatMutation.isPending,
    requestCycleActive,
    playgroundBuildPending,
    saved,
    currentSpec,
    runRequest,
    onJsonRepairRequestHandled,
  ]);

  const editBrief = () => {
    setBriefGoalDraft(saved.brief.goal);
    setBriefRequirementsDraft(saved.brief.requirements.join('\n'));
    setBriefAssumptionsDraft(saved.brief.assumptions.join('\n'));
    setBriefOpenQuestionsDraft(saved.brief.openQuestions.join('\n'));
    setBriefEditing(true);
  };

  const saveBrief = () => {
    setSaved((current) => ({
      ...current,
      brief: {
        goal: briefGoalDraft.trim().slice(0, 1000),
        requirements: noteLines(briefRequirementsDraft),
        assumptions: noteLines(briefAssumptionsDraft),
        openQuestions: noteLines(briefOpenQuestionsDraft),
      },
    }));
    setBriefEditing(false);
  };

  const clearTransientConversationState = () => {
    chatMutation.reset();
    setSaved((current) => ({
      ...current,
      repair: createEmptyRepairRecoveryState<CircuitSpec, CircuitBuildChatInput>(),
    }));
    setProposalSvg('');
    setProposalError('');
    setRepairLessonNotice(null);
    clearProposalQualityReview();
    setRejectedProposalSvg('');
    setRejectedPreviewOpen(false);
    setRejectedSpecCopyState('idle');
    setExternalFixCopiedContextKey(null);
    setExternalFixCopyState('idle');
    setBriefEditing(false);
  };

  const clearCurrentConversation = () => {
    if (chatMutation.isPending || requestCycleActive || playgroundBuildPending) return;
    clearTransientConversationState();
    setSaved(normalizeSavedState(null));
    setMode('chat');
    setHistoryOpen(false);
    setClearChatOpen(false);
  };

  const startNewConversation = () => {
    if (chatMutation.isPending || requestCycleActive || playgroundBuildPending) return;
    const now = getNextBuilderHistoryTimestamp(activeSession.updatedAt);
    const currentSession = createBuilderHistorySession({
      id: activeSessionId,
      saved,
      currentSpec,
      mode,
      now,
      createdAt: activeSession.createdAt,
    });
    const nextSession = createBuilderHistorySession({
      id: createHistoryId(),
      saved: normalizeSavedState(null),
      currentSpec,
      mode: 'chat',
    });
    setSessions((current) => upsertBuilderHistorySession(
      upsertBuilderHistorySession(current, currentSession),
      nextSession,
    ));
    clearTransientConversationState();
    setActiveSessionId(nextSession.id);
    setSaved(nextSession.saved);
    setMode('chat');
    setHistoryOpen(false);
  };

  const openHistorySession = (session: BuilderHistoryEntry) => {
    if (
      session.id === activeSessionId ||
      chatMutation.isPending ||
      requestCycleActive ||
      playgroundBuildPending
    ) {
      setHistoryOpen(false);
      return;
    }
    const now = getNextBuilderHistoryTimestamp(activeSession.updatedAt);
    const currentSession = createBuilderHistorySession({
      id: activeSessionId,
      saved,
      currentSpec,
      mode,
      now,
      createdAt: activeSession.createdAt,
    });
    setSessions((current) => upsertBuilderHistorySession(current, currentSession));
    pendingRestoreRef.current = {
      sessionId: session.id,
      specSignature: JSON.stringify(session.currentSpec),
      spec: session.currentSpec,
    };
    clearTransientConversationState();
    setActiveSessionId(session.id);
    setSaved(session.saved);
    setMode(session.mode);
    onApplySpec(session.currentSpec, 'history');
    setHistoryOpen(false);
  };

  const deleteHistorySession = async () => {
    const target = historyDeleteTarget;
    if (
      !target ||
      historyDeleteMutation.isPending ||
      historySyncMutation.isPending ||
      chatMutation.isPending ||
      requestCycleActive ||
      playgroundBuildPending
    ) return;

    setHistoryDeleteError('');
    try {
      await historyDeleteMutation.mutateAsync({ sessionId: target.id });
      const nextSessions = sessions.filter((session) => session.id !== target.id);

      if (target.id === activeSessionId) {
        const nextSession = createBuilderHistorySession({
          id: createHistoryId(),
          saved: normalizeSavedState(null),
          currentSpec,
          mode: 'chat',
        });
        nextSessions.unshift(nextSession);
        pendingRestoreRef.current = null;
        clearTransientConversationState();
        setActiveSessionId(nextSession.id);
        setSaved(nextSession.saved);
        setMode('chat');
      }

      setSessions(nextSessions);
      setHistoryDeleteTarget(null);
      void queryClient.invalidateQueries({
        queryKey: [...getListCircuitBuilderHistoryQueryKey(), userId],
      });
      void queryClient.invalidateQueries({
        queryKey: [...getListDeletedCircuitBuilderHistoryQueryKey(), userId],
      });
    } catch {
      setHistoryDeleteError('This conversation could not be deleted. It is still saved; please try again.');
    }
  };

  const prepareComponentPrompt = (
    entry: CircuitComponentLibraryEntry | CircuitSymbolSearchItem,
  ) => {
    if ('id' in entry) {
      const description = [
        entry.shortDescription || entry.description,
        entry.longDescription,
        entry.keywords ? `Search terms: ${entry.keywords}` : '',
        entry.researchStatus === 'needs_review'
          ? 'Description status: needs review; purpose is unverified.'
          : '',
      ].filter(Boolean).join(' ');
      composerRef.current?.setDraft(
        `Use this exact KiCad symbol ID: ${entry.id}. Add ${entry.name} to my current schematic using its real library pin names and positions.${description ? ` Symbol details: ${description}.` : ''}`,
      );
      return;
    }
    composerRef.current?.setDraft(
      entry.category === 'Drawing'
        ? `Add a ${entry.displayName} (${entry.type}) drawing annotation to my current schematic. Do not treat it as an electrical component.`
        : `Use a ${entry.displayName} (${entry.type}) in my current design. Reference: ${entry.shortDescription} ${entry.longDescription} Use its supported pin model and ask me for any missing ratings or verified pinout before assuming them.`,
    );
  };

  const prepareSuggestedAction = (
    action: CircuitBuilderSuggestedAction,
  ) => {
    composerRef.current?.setDraft(action.prompt);
  };

  const selectBuildMode = () => {
    if (
      !historyHydrated ||
      chatMutation.isPending ||
      requestCycleActive ||
      playgroundBuildPending
    ) return;
    clearProposalQualityReview();
    const standby = saved.standbyBuildWork ??
      getLegacyStandbyBuildWork(saved.messages, currentSpec, saved.brief);
    setMode('build');
    if (!standby) {
      return;
    }

    setPlaygroundBuildError('');
    if (canContinueAppliedReview) {
      void submitReviewReport({
        request: normalizeCircuitBuildRequest({
          ...standby.request,
          mode: 'build',
          currentSpec,
          brief: saved.brief,
        }),
        userMessageAlreadySaved: true,
      });
      return;
    }
    void sendStandbyBuildToPlayground(standby);
  };

  const sendStandbyBuildToPlayground = async (standby: StandbyBuildWork) => {
    if (playgroundBuildPending) return;

    const description = formatPlaygroundBuildDescription(standby.request);
    if (description.length > 30_000) {
      setPlaygroundBuildError(
        'The build description and current schematic are too large to send. Shorten the request or simplify the current drawing, then try again.',
      );
      return;
    }

    setPlaygroundBuildPending(true);
    setPlaygroundBuildError('');
    setPlaygroundSpecCopyState(null);
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}api/circuits/playground-build`,
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description }),
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { reply?: unknown; error?: unknown }
        | null;
      if (!response.ok) {
        throw new Error(
          payload && typeof payload.error === 'string'
            ? payload.error
            : 'Playground Gemini could not complete the request.',
        );
      }
      if (!payload || typeof payload.reply !== 'string') {
        throw new Error('Playground Gemini returned an unreadable response.');
      }

      const extracted = extractPlaygroundSpec(payload.reply);
      let candidateSpec: CircuitBuildChatInput['currentSpec'] | null = null;
      let candidateTopology: CircuitTopology | undefined;
      if (extracted.spec) {
        try {
          const parsedSpec: unknown = JSON.parse(extracted.spec);
          candidateSpec = asCircuitSpec(parsedSpec);
          candidateTopology = isRecord(parsedSpec)
            ? asCircuitTopology(parsedSpec.topology)
            : undefined;
        } catch {
          candidateSpec = null;
        }
      }
      const resultMessage = extracted.spec
        ? newMessage(
            'assistant',
            candidateSpec
              ? 'Playground Gemini returned a CircuitSpec and staged it for review. Its preview is hidden until you choose Ready for review; it has not been applied to your workbench.'
              : 'Playground Gemini returned CircuitSpec text that could not be staged. You can still copy it below.',
            undefined,
            {
              playgroundCircuitSpec: extracted.spec,
              ...(extracted.accompanyingReply
                ? { playgroundCircuitReply: extracted.accompanyingReply }
                : {}),
            },
          )
        : newMessage(
            'assistant',
            'Playground Gemini needs more detail before it can return a CircuitSpec. Its reply is shown below; your workbench was not changed.',
            undefined,
            { playgroundCircuitReply: extracted.accompanyingReply },
          );

      setProposal(
        candidateSpec
          ? {
              summary: `${candidateSpec.title} · Playground draft`,
              spec: candidateSpec,
              ...(candidateTopology ? { topology: candidateTopology } : {}),
            }
          : null,
      );
      setProposalValidation(null);
      setProposalSvg('');
      setProposalError('');
      setProposalRepairLesson(null);
      setProposalQualityReview({ kind: 'idle' });
      setLastRequest(standby.request);
      setReviewSession(
        candidateSpec
          ? {
              originalRequest: standby.request.message.slice(0, 3000),
              designBrief: standby.request.brief ?? saved.brief,
              phase: 'ready',
              workbenchBaseFingerprint: getCircuitSpecFingerprint(
                standby.request.currentSpec,
              ),
            }
          : null,
      );
      setSaved((current) => ({
        ...current,
        standbyBuildWork: null,
        messages: [...current.messages, resultMessage].slice(-60),
      }));
      setMode('build');
    } catch (error) {
      setMode('build');
      setPlaygroundBuildError(
        `${error instanceof Error ? error.message : 'Playground Gemini could not complete the request.'} Your build request is still saved. Click Build again to retry.`,
      );
    } finally {
      setPlaygroundBuildPending(false);
      void queryClient.invalidateQueries({
        queryKey: getGetAiUsageQueryKey(),
      });
    }
  };

  const discardProposal = () => {
    setProposalPreviewOpen(false);
    setSaved((current) => ({
      ...current,
      repair: discardStagedRepairProposal(current.repair),
    }));
    setProposalSvg('');
    setReviewSession(null);
    clearProposalQualityReview();
  };

  const reviseProposalFromFeedback = async (
    reason: ProposalFeedbackReason,
    details: string,
  ) => {
    const currentProposal = proposal;
    const revisionSpec = currentProposal?.spec ?? currentSpec;
    if (!revisionSpec || chatMutation.isPending || requestCycleActive || playgroundBuildPending) return;
    const reasonText: Record<ProposalFeedbackReason, string> = {
      'incorrect-wiring': 'the wiring was incorrect',
      'wrong-parts-or-values': 'the parts or values were wrong',
      'poor-readability': 'the schematic was hard to read',
      'missed-request': 'the proposal did not match the request',
      other: 'another issue needed correction',
    };
    const goal = saved.brief.goal.trim() ||
      lastRequest?.message.trim() ||
      revisionSpec.title;
    const userDetail = details.trim()
      ? ` My detail: ${details.trim().slice(0, 500)}`
      : '';
    const revisionPrompt = [
      `Please revise the "${revisionSpec.title}" circuit based on my feedback: ${reasonText[reason]}.${userDetail}`,
      `Keep the original goal: "${goal.slice(0, 600)}".`,
      'Address the specific issue, improve the schematic readability where needed, and do not invent missing ratings or values.',
      'Return a new staged proposal for me to review; do not apply it to the workbench.',
    ].join(' ').slice(0, 3000);
    const history = saved.messages
      .slice(-8)
      .map(({ role, content }) => ({ role, content }));
    const request: CircuitBuildChatInput = {
      message: revisionPrompt,
      mode: 'build',
      currentSpec: revisionSpec,
      history,
      brief: saved.brief,
    };
    setRejectedProposalSpec(revisionSpec);
    setRejectedProposalSvg(renderRejectedProposalPreview(revisionSpec));
    setSaved((current) => ({
      ...current,
      messages: [...current.messages, newMessage('user', revisionPrompt)].slice(-60),
    }));
    if (currentProposal) discardProposal();
    await runRequest(
      request,
      composerRef.current?.getDraftRevision() ?? 0,
      undefined,
      true,
      true,
      undefined,
      revisionSpec,
    );
  };

  const applyProposal = (confirmReplacingWorkbench = false) => {
    if (
      !proposal ||
      !proposalSvg ||
      !proposalValidation ||
      !reviewCanApply ||
      reviewContinuationPending ||
      proposalQualityReview.kind === 'loading'
    ) return;
    const workbenchChanged =
      hasUnappliedJsonEdits ||
      Boolean(
        reviewSession?.workbenchBaseFingerprint &&
        reviewSession.workbenchBaseFingerprint !== currentSpecFingerprint,
      );
    if (workbenchChanged && !confirmReplacingWorkbench) {
      setApplyChangedWorkbenchOpen(true);
      return;
    }
    setAppliedProposalFeedback({
      id: ++appliedProposalFeedbackIdRef.current,
      circuitTitle: proposal.spec.title,
      requestSummary: saved.brief.goal || lastRequest?.message || '',
      specSignature: JSON.stringify(proposal.spec),
    });
    onApplySpec(proposal.spec);
    if (reviewSession) {
      setReviewSession({
        ...reviewSession,
        workbenchBaseFingerprint: getCircuitSpecFingerprint(proposal.spec),
      });
    }
    if (proposalRepairLesson) void saveRepairLesson(proposalRepairLesson);
    setProposalPreviewOpen(false);
    setSaved((current) => ({
      ...current,
      repair: clearAppliedRepairRecovery(current.repair),
    }));
    setProposalSvg('');
    clearProposalQualityReview();
    setRejectedProposalSvg('');
    setExternalFixCopiedContextKey(null);
    setExternalFixCopyState('idle');
  };

  const errorMessage = retryFeedback?.message ?? (
    chatMutation.error instanceof Error
      ? chatMutation.error.message
      : 'The request did not go through. Your message is still here.'
  );
  const retryRecoveryKind = getRetryRecoveryKind(
    repairDiagnostics,
    retryFeedback?.validationFindings ?? [],
    rejectedProposalSpec,
  );
  const recoveryReviewPending = Boolean(
    rejectedProposalSpec && proposalQualityReview.kind !== 'ready',
  );
  const isExternalCircuitFixProposal =
    proposal?.summary.startsWith('External correction:') ?? false;
  const displayedProposalValidation = reviewSession?.phase === 'ready'
    ? null
    : reviewSession?.validation ?? proposalValidation;
  const displayedTopologyErrors = displayedProposalValidation?.topologyErrors ?? [];
  const displayedTopologyWarnings = displayedProposalValidation?.topologyWarnings ?? [];
  const displayedStructuralErrors = displayedProposalValidation?.errors.filter(
    (finding) => !displayedTopologyErrors.includes(finding),
  ) ?? [];
  const displayedLayoutWarnings = displayedProposalValidation?.warnings.filter(
    (warning) => !displayedTopologyWarnings.includes(warning),
  ) ?? [];
  const reviewCanApply = !reviewSession || (
    ['preview', 'visual-review'].includes(reviewSession.phase) &&
    (reviewSession.validation?.errors.length ?? proposalValidation?.errors.length ?? 1) === 0
  );
  const mayShowProposalPreview = !reviewSession ||
    ['preview', 'visual-review'].includes(reviewSession.phase);
  const hasBrief = Boolean(saved.brief.goal || saved.brief.requirements.length || saved.brief.assumptions.length || saved.brief.openQuestions.length);
  const retryHistorySync = () => {
    if (!historyQuery.isSuccess || !historyDeletionsQuery.isSuccess) {
      void historyQuery.refetch();
      void historyDeletionsQuery.refetch();
      return;
    }

    void syncHistorySessions(sessions)
      .then(() => setHistorySaveError(''))
      .catch(() => {
        setHistorySaveError('Could not sync conversation history to your account. This device still has its local copy.');
      });
  };

  return (
    <section className="builder-chat" aria-label="Conversational circuit builder" data-testid="panel-circuit-builder-chat">
      <header className="builder-chat__header">
        <div className="builder-chat__identity">
          <div>
            <h2>Build through conversation</h2>
            <p className="builder-chat__session-title" title={activeSession.title}>{activeSession.title}</p>
          </div>
        </div>
        <div className="builder-chat__header-tools">
          <button
            className="builder-chat__icon-link"
            type="button"
            onClick={startNewConversation}
            disabled={!historyHydrated || chatMutation.isPending || requestCycleActive || playgroundBuildPending}
            aria-label="Start a new conversation"
            title="Start a new conversation"
            data-testid="button-new-builder-conversation"
          >
            <Plus aria-hidden="true" />
          </button>
          <button
            className={`builder-chat__icon-link${historyOpen ? ' is-active' : ''}`}
            type="button"
            onClick={() => setHistoryOpen((open) => !open)}
            disabled={!historyHydrated || chatMutation.isPending || requestCycleActive || playgroundBuildPending}
            aria-expanded={historyOpen}
            aria-controls="builder-conversation-history"
            aria-label={`Recent conversations, ${sessions.length} saved`}
            title="Recent conversations"
            data-testid="button-builder-history"
          >
            <History aria-hidden="true" />
          </button>
          <button
            className={`builder-chat__icon-link${memoryOpen ? ' is-active' : ''}`}
            type="button"
            onClick={() => setMemoryOpen(true)}
            disabled={!historyHydrated}
            aria-expanded={memoryOpen}
            aria-label="Review saved assumptions"
            title="What I remember"
            data-testid="button-builder-memory"
          >
            <Brain aria-hidden="true" />
          </button>
          <button
            className="builder-chat__icon-link"
            type="button"
            onClick={() => setComponentLibraryOpen(true)}
            aria-label="Open component library"
            title="Browse component library"
            data-testid="button-open-component-library"
          >
            <Library aria-hidden="true" />
          </button>
          <button
            className="builder-chat__icon-link"
            type="button"
            onClick={() => setClearChatOpen(true)}
            disabled={!historyHydrated || chatMutation.isPending || requestCycleActive || playgroundBuildPending}
            aria-label="Clear current chat"
            title="Clear current chat"
            data-testid="button-clear-builder-chat"
          >
            <Trash2 aria-hidden="true" />
          </button>
        </div>
      </header>

      <CircuitBuilderMemoryDialog
        open={memoryOpen}
        onOpenChange={setMemoryOpen}
        historyImportStatus={historyImportStatus}
        onRetryHistoryImport={() => void runHistoryImport()}
      />

      {historyOpen && (
        <section
          className="builder-chat__history"
          id="builder-conversation-history"
          aria-label="Recent conversations"
          data-testid="panel-builder-history"
        >
          <div className="builder-chat__history-heading">
            <div>
              <strong>Recent chats</strong>
              <span>{sessions.length} saved</span>
            </div>
            <button type="button" className="builder-chat__text-link" onClick={() => setHistoryOpen(false)}>Close</button>
          </div>
          {historySaveError && (
            <p className="builder-chat__history-error" role="status">
              {historySaveError}{' '}
              <button className="builder-chat__text-link" type="button" onClick={retryHistorySync} data-testid="button-retry-history-sync">
                Retry sync
              </button>
            </p>
          )}
          <div className="builder-chat__history-list" role="list">
            {sessions.map((session) => (
              <div className="builder-chat__history-row" key={session.id} role="listitem">
                <button
                  type="button"
                  className={`builder-chat__history-item${session.id === activeSessionId ? ' is-current' : ''}`}
                  onClick={() => openHistorySession(session)}
                  disabled={!historyHydrated || historyDeleteMutation.isPending || chatMutation.isPending || requestCycleActive || playgroundBuildPending}
                  aria-current={session.id === activeSessionId ? 'page' : undefined}
                  data-testid={`button-builder-history-${session.id}`}
                >
                  <span className="builder-chat__history-item-top">
                    <strong>{session.title}</strong><time dateTime={new Date(session.updatedAt).toISOString()}>{formatHistoryTime(session.updatedAt)}</time>
                  </span>
                  <span className="builder-chat__history-preview">{getBuilderHistoryPreview(session.saved.messages)}</span>
                </button>
                <button
                  type="button"
                  className="builder-chat__history-delete"
                  onClick={() => {
                    setHistoryDeleteError('');
                    setHistoryDeleteTarget(session);
                  }}
                  disabled={!historyHydrated || historyDeleteMutation.isPending || historySyncMutation.isPending || chatMutation.isPending || requestCycleActive || playgroundBuildPending}
                  aria-label={`Delete conversation: ${session.title}`}
                  title="Delete conversation"
                  data-testid={`button-delete-builder-history-${session.id}`}
                >
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {historySaveError && !historyOpen && (
        <p className="builder-chat__history-error" role="status">
          {historySaveError}{' '}
          <button className="builder-chat__text-link" type="button" onClick={retryHistorySync} data-testid="button-retry-history-sync">
            Retry sync
          </button>
        </p>
      )}

      <div className="builder-chat__mode-row">
        <div className="builder-chat__mode-tabs" role="tablist" aria-label="Conversation mode" data-testid="group-builder-modes">
          <button type="button" role="tab" aria-selected={mode === 'chat'} className={mode === 'chat' ? 'is-active' : ''} onClick={() => setMode('chat')} disabled={!historyHydrated || chatMutation.isPending || requestCycleActive || playgroundBuildPending} data-testid="button-builder-mode-chat">
            <MessageCircle aria-hidden="true" /> Chat
          </button>
          <button type="button" role="tab" aria-selected={mode === 'build'} className={mode === 'build' ? 'is-active' : ''} onClick={selectBuildMode} disabled={!historyHydrated || chatMutation.isPending || requestCycleActive || playgroundBuildPending} data-testid="button-builder-mode-build">
            <Wrench aria-hidden="true" /> Build
          </button>
        </div>
        <button
          type="button"
          className={`builder-chat__auto-retry${autoRetryEnabled ? ' is-on' : ''}`}
          aria-pressed={autoRetryEnabled}
          aria-label={`Automatic retries ${autoRetryEnabled ? 'on' : 'off'}`}
          title={autoRetryEnabled
            ? 'On: allow up to three automatic retries. Turn off to inspect a rejected CircuitSpec and its findings without automatic retries.'
            : 'Off: make one attempt, then show any rejected CircuitSpec and findings for manual editing or retry.'}
          onClick={() => setAutoRetryEnabled((enabled) => !enabled)}
          disabled={chatMutation.isPending || requestCycleActive || playgroundBuildPending}
          data-testid="button-auto-retry-toggle"
        >
          <span>Auto-retry</span>
          <strong>{autoRetryEnabled ? 'On' : 'Off'}</strong>
        </button>
        <p className="builder-chat__sr-only" role="status" aria-live="polite" data-testid="status-builder-mode">{mode === 'chat' ? 'Clarify the idea, no edits proposed' : 'Shape an editable draft for review'}</p>
      </div>
      {playgroundBuildError && (
        <p
          className="builder-chat__playground-error"
          role="alert"
          data-testid="status-playground-build-error"
        >
          {playgroundBuildError}
        </p>
      )}
      {canRepairCurrentDraft &&
        validationFindings.length > 0 &&
        dismissedRepairNoticeKey !== repairNoticeKey && (
        <div className="builder-chat__repair-notice" data-testid="panel-repair-current-draft">
          <div>
            <strong>{validationFindings.length} structural issue{validationFindings.length === 1 ? '' : 's'} found</strong>
            <p>Studio will check the fix. Your drawing changes only when you apply it.</p>
          </div>
          <div className="builder-chat__repair-notice-actions">
            <button
              type="button"
              className="builder-chat__repair-action"
              onClick={repairCurrentDraft}
              disabled={aiUnavailable || chatMutation.isPending || requestCycleActive || playgroundBuildPending || briefEditing || !!proposal || recoveryReviewPending}
              title={proposal ? 'Apply or discard the staged proposal first.' : undefined}
              data-testid="button-repair-current-draft"
            >
              <Wrench aria-hidden="true" />
              {requestCycleActive ? 'Repairing…' : 'Repair draft with AI'}
            </button>
            <button
              type="button"
              className="builder-chat__repair-dismiss"
              onClick={() => setDismissedRepairNoticeKey(repairNoticeKey)}
              aria-label="Close structural issue banner"
              title="Close"
              data-testid="button-dismiss-repair-notice"
            >
              <X aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="builder-chat__body">
        <div className="builder-chat__conversation">
          <div className="builder-chat__thread" role="log" aria-live="polite" aria-label="Conversation" data-testid="list-builder-messages">
            {visibleMessages.map((message, index) => {
              const assistantQuestion = message.role === 'assistant'
                ? getFinalAssistantQuestion(message.content)
                : null;
              const suggestedActions = message.role === 'assistant'
                ? getContextualSuggestedActions(
                    message.content,
                    Array.isArray(message.suggestedActions)
                      ? message.suggestedActions.filter(isSuggestedAction)
                      : [],
                  ).slice(0, 2)
                : [];
              const outputCopyState =
                playgroundSpecCopyState?.messageId === message.id
                  ? playgroundSpecCopyState.state
                  : 'idle';
              return (
              <article className={`builder-chat__message is-${message.role}`} key={message.id} data-testid={`message-builder-${message.role}-${index}`}>
                <span className="builder-chat__message-label">{message.role === 'assistant' ? 'Studio' : 'You'}</span>
                <p>{message.content}</p>
                {(message.playgroundCircuitSpec || message.playgroundCircuitReply) && (
                  <section
                    className="builder-chat__playground-output"
                    aria-label={message.playgroundCircuitSpec ? 'Generated CircuitSpec' : 'Playground Gemini reply'}
                    data-testid={`panel-playground-output-${index}`}
                  >
                    <div className="builder-chat__playground-output-head">
                      <strong>{message.playgroundCircuitSpec ? 'CircuitSpec' : 'Playground Gemini reply'}</strong>
                      <button
                        type="button"
                        className="builder-chat__playground-copy"
                        onClick={() => void copyPlaygroundOutput(message)}
                        data-testid={`button-copy-playground-output-${index}`}
                      >
                        {outputCopyState === 'copied'
                          ? <Check aria-hidden="true" />
                          : <Copy aria-hidden="true" />}
                        {outputCopyState === 'copied'
                          ? 'Copied'
                          : message.playgroundCircuitSpec
                            ? 'Copy CircuitSpec'
                            : 'Copy reply'}
                      </button>
                    </div>
                    {message.playgroundCircuitReply && (
                      <p className="builder-chat__playground-reply">
                        {message.playgroundCircuitReply}
                      </p>
                    )}
                    {message.playgroundCircuitSpec && (
                      <div
                        className="builder-chat__preview-empty"
                        role="note"
                        data-testid={`status-playground-preview-hidden-${index}`}
                      >
                        Preview hidden until structural review begins in the staged proposal.
                      </div>
                    )}
                    {message.playgroundCircuitSpec && (
                      <pre>{message.playgroundCircuitSpec}</pre>
                    )}
                    {outputCopyState === 'error' && (
                      <span className="builder-chat__playground-copy-error" role="status">
                        Clipboard access failed.
                      </span>
                    )}
                    {message.playgroundCircuitSpec && (
                      <span className="builder-chat__playground-disclaimer">
                        Staged for review · not applied to the workbench
                      </span>
                    )}
                  </section>
                )}
                {suggestedActions.length > 0 && (
                  <div className="builder-chat__suggested-actions" data-testid={`list-builder-suggested-actions-${index}`}>
                    <span>{assistantQuestion ? 'Possible replies' : 'Suggested next steps'} · review before sending</span>
                    <div>
                      {suggestedActions.map((action, actionIndex) => (
                        <button
                          key={`${message.id}-action-${actionIndex}`}
                          type="button"
                          onClick={() => prepareSuggestedAction(action)}
                          data-testid={`button-builder-suggested-action-${index}-${actionIndex}`}
                        >
                          {action.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </article>
              );
            })}
            {(chatMutation.isPending || requestCycleActive || playgroundBuildPending) && (
              <div className="builder-chat__thinking" role="status" data-testid="status-builder-loading">
                <span className="builder-chat__thinking-mark"><Sparkles aria-hidden="true" /></span>
                <span><i /><i /><i /></span>
                <small>{playgroundBuildPending
                  ? 'Asking Playground Gemini for a CircuitSpec'
                  : retryAttempt > 0
                  ? retryKind === 'format'
                    ? `Fixing response format · retry ${retryAttempt} of ${MAX_AUTO_RETRIES}`
                    : retryKind === 'repair'
                    ? `Preparing proposal · retry ${retryAttempt} of ${MAX_AUTO_RETRIES}`
                    : `Automatic retry ${retryAttempt} of ${MAX_AUTO_RETRIES}`
                  : mode === 'build' ? 'Working through a draft' : 'Thinking it through'}</small>
                {repairStopAvailable && (
                  <button
                    type="button"
                    className="builder-chat__text-link"
                    onClick={() => {
                      stopRepairAfterAttemptRef.current = true;
                      setRepairStopRequested(true);
                    }}
                    disabled={repairStopRequested}
                    data-testid="button-stop-repair-after-current-attempt"
                  >
                    {repairStopRequested ? 'Stopping after this attempt…' : 'Stop after this attempt'}
                  </button>
                )}
              </div>
            )}
          </div>
          {retryFeedback && !requestCycleActive && (
            <>
              <div className="builder-chat__error" role="alert" data-testid="status-builder-error">
                <span>{errorMessage}</span>
                {rejectedProposalSpec && (
                  <section
                    className="builder-chat__quality-review builder-chat__rejected-review"
                    aria-label="AI review of the rejected proposal"
                    data-testid="panel-rejected-proposal-review"
                  >
                    <strong>AI review before repair</strong>
                    {proposalQualityReview.kind === 'loading' && (
                      <p role="status">Reviewing the rejected proposal. Repair and rewire actions unlock when review finishes.</p>
                    )}
                    {proposalQualityReview.kind === 'idle' && (
                      <p role="status">Starting the review. Repair and rewire actions are locked until it finishes.</p>
                    )}
                    {proposalQualityReview.kind === 'unavailable' && (
                      <>
                        <p>AI review is unavailable. Repair and rewire actions stay locked until the review succeeds.</p>
                        {proposalQualityReview.fallbackReview?.readabilityWarnings.length ? (
                          <ul>
                            {proposalQualityReview.fallbackReview.readabilityWarnings.map((warning, index) => (
                              <li key={`fallback-review-${index}`}>{warning}</li>
                            ))}
                          </ul>
                        ) : null}
                        <button
                          type="button"
                          className="builder-chat__text-link"
                          onClick={retryProposalQualityReview}
                          data-testid="button-retry-rejected-proposal-review"
                        >
                          Retry AI review
                        </button>
                      </>
                    )}
                    {proposalQualityReview.kind === 'ready' && (
                      <>
                        <p>
                          Review complete. {proposalQualityReview.learningSaved
                            ? 'The private note was saved.'
                            : 'Review feedback could not be saved yet.'}
                        </p>
                        {proposalQualityReview.review.commendations.length > 0 && (
                          <div className="builder-chat__quality-review-group">
                            <strong>Strengths</strong>
                            <ul>{proposalQualityReview.review.commendations.map((item, index) => <li key={`rejected-commendation-${index}`}>{item}</li>)}</ul>
                          </div>
                        )}
                        {proposalQualityReview.review.intentConcerns.length > 0 && (
                          <div className="builder-chat__quality-review-group">
                            <strong>Possible request mismatches</strong>
                            <ul>{proposalQualityReview.review.intentConcerns.map((item, index) => <li key={`rejected-intent-${index}`}>{item}</li>)}</ul>
                          </div>
                        )}
                        {proposalQualityReview.review.readabilityWarnings.length > 0 && (
                          <div className="builder-chat__quality-review-group is-layout">
                            <strong>Readability warnings</strong>
                            <ul>{proposalQualityReview.review.readabilityWarnings.map((item, index) => <li key={`rejected-readability-${index}`}>{item}</li>)}</ul>
                          </div>
                        )}
                        {proposalQualityReview.review.unknowns.length > 0 && (
                          <div className="builder-chat__quality-review-group">
                            <strong>Unknowns to confirm</strong>
                            <ul>{proposalQualityReview.review.unknowns.map((item, index) => <li key={`rejected-unknown-${index}`}>{item}</li>)}</ul>
                          </div>
                        )}
                        {!proposalQualityReview.learningSaved && (
                          <button
                            type="button"
                            className="builder-chat__text-link"
                            onClick={retryProposalReviewLearning}
                            data-testid="button-retry-review-learning"
                          >
                            Retry saving review feedback
                          </button>
                        )}
                      </>
                    )}
                    {proposalQualityReview.kind === 'skipped' && (
                      <p>Review is not available for this user-supplied correction.</p>
                    )}
                  </section>
                )}
                <div className="builder-chat__retry-actions">
                  {retryFeedback.canRetryManually && (
                    <button type="button" className="builder-chat__text-link" onClick={retryRequest} disabled={!lastRequest || hasUnappliedJsonEdits || recoveryReviewPending} data-testid="button-retry-builder-chat">
                      {rejectedProposalSpec && retryFeedback.validationFindings?.length ? 'Continue repair' : 'Retry'}
                    </button>
                  )}
                  {retryRecoveryKind && (
                    <button
                      type="button"
                      className="builder-chat__fresh-retry"
                      onClick={() => void runRecoveryRetry()}
                      disabled={!lastRequest || hasUnappliedJsonEdits || recoveryReviewPending}
                      data-testid={`button-${retryRecoveryKind}-circuit`}
                    >
                      {retryRecoveryKind === 'rewire' ? 'Rewire circuit' : 'Rebuild circuit'}
                    </button>
                  )}
                </div>
              </div>
              {!!retryFeedback.validationFindings?.length && (
                <details className="builder-chat__validation-findings" data-testid="list-builder-validation-findings">
                  <summary>
                    <strong>{retryFeedback.validationFindings.length} blocking validation error{retryFeedback.validationFindings.length === 1 ? '' : 's'}</strong>
                  </summary>
                  <ol>{retryFeedback.validationFindings.map((finding, index) => <li key={`failure-${index}`}>{finding}</li>)}</ol>
                </details>
              )}
              {!!retryFeedback.validationWarnings?.length && (
                <details className="builder-chat__validation-findings is-warning" data-testid="list-builder-validation-warnings">
                  <summary>
                    <strong>{retryFeedback.validationWarnings.length} advisory warning{retryFeedback.validationWarnings.length === 1 ? '' : 's'} (not blocking)</strong>
                  </summary>
                  <ol>{retryFeedback.validationWarnings.map((warning, index) => <li key={`warning-${index}`}>{warning}</li>)}</ol>
                </details>
              )}
              {rejectedProposalSpec && (
                <section
                  className="builder-chat__rejected-preview"
                  aria-label="Schematic needing repair"
                  data-testid="preview-rejected-proposal"
                >
                  <div className="builder-chat__rejected-preview-head">
                    <span className="builder-chat__repair-badge">Needs repair</span>
                    {!!rejectedProposalSvg && (
                      <button
                        type="button"
                        className="builder-chat__rejected-preview-toggle"
                        aria-haspopup="dialog"
                        aria-controls="dialog-rejected-proposal-preview"
                        onClick={() => setRejectedPreviewOpen(true)}
                        data-testid="button-toggle-rejected-preview"
                      >
                        <Maximize2 aria-hidden="true" />
                        Expand preview
                      </button>
                    )}
                    <span className="builder-chat__rejected-preview-title">{rejectedProposalSpec.title}</span>
                  </div>
                  {rejectedProposalSvg
                    ? <div
                        className="builder-chat__preview builder-chat__rejected-preview-canvas"
                      >
                        <div className="builder-chat__svg" dangerouslySetInnerHTML={{ __html: rejectedProposalSvg }} />
                      </div>
                    : <p className="builder-chat__rejected-preview-empty">This schematic could not be rendered yet.</p>}
                  <p className="builder-chat__rejected-preview-note">Preview only · not applied</p>
                </section>
              )}
              {rejectedProposalSpec && (
                <details className="builder-chat__rejected" data-testid="details-rejected-proposal">
                  <summary>Inspect rejected CircuitSpec (read-only; not applied)</summary>
                  <div className="builder-chat__rejected-copy-row">
                    <button
                      type="button"
                      className="builder-chat__text-link builder-chat__rejected-copy"
                      onClick={copyRejectedSpec}
                      data-testid="button-copy-rejected-spec"
                    >
                      {rejectedSpecCopyState === 'copied' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                      {rejectedSpecCopyState === 'copied' ? 'Copied' : 'Copy CircuitSpec'}
                    </button>
                    {rejectedSpecCopyState === 'error' && (
                      <span className="builder-chat__rejected-copy-error" role="status">
                        Clipboard access failed.
                      </span>
                    )}
                    <button
                      type="button"
                      className="builder-chat__text-link builder-chat__rejected-copy builder-chat__external-fix-copy"
                      onClick={copyExternalCircuitFixPrompt}
                      disabled={!externalFixContext || chatMutation.isPending || requestCycleActive || playgroundBuildPending || externalFixValidationPending}
                      data-testid="button-copy-external-repair-context"
                    >
                      {externalFixCopyState === 'copied' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                      {externalFixCopyState === 'copied' ? 'Context copied' : 'Copy context for external help'}
                    </button>
                    {externalFixCopyState === 'error' && (
                      <span className="builder-chat__rejected-copy-error" role="status">
                        Clipboard access failed. Allow clipboard access and try again.
                      </span>
                    )}
                  </div>
                  <pre>{JSON.stringify(rejectedProposalSpec, null, 2)}</pre>
                </details>
              )}
              {showExternalFixPaste && externalFixContext && (
                <section
                  className="builder-chat__external-fix"
                  aria-label="Paste an external CircuitSpec fix"
                  data-testid="panel-external-circuit-fix"
                >
                  <h3>Paste the corrected CircuitSpec</h3>
                  <p>Paste a complete correction to preview it. A generalized drawing lesson may be shared with all Circuit Studio users; your raw circuit and chat stay private. The drawing changes only if you apply the staged replacement.</p>
                  <label htmlFor="external-circuit-fix-json">Corrected CircuitSpec JSON</label>
                  <textarea
                    id="external-circuit-fix-json"
                    value={externalFixDraft}
                    maxLength={50000}
                    onChange={(event) => {
                      setExternalFixDraft(event.target.value);
                      setExternalFixFeedback('');
                    }}
                    onPaste={(event) => {
                      const pastedText = event.clipboardData.getData('text');
                      if (pastedText.trim()) {
                        const target = event.currentTarget;
                        window.setTimeout(() => {
                          const completeDraft = target.value.slice(0, 50000);
                          if (completeDraft.trim()) {
                            void submitExternalCircuitFix(completeDraft, true);
                          }
                        }, 0);
                      }
                    }}
                    disabled={chatMutation.isPending || requestCycleActive || playgroundBuildPending || externalFixValidationPending}
                    spellCheck={false}
                    rows={8}
                    placeholder="Paste the complete CircuitSpec JSON (code fences are okay)."
                    data-testid="input-external-circuit-fix"
                  />
                  {externalFixFeedback && (
                    <p className="builder-chat__external-fix-feedback is-error" role="alert">
                      {externalFixFeedback}
                    </p>
                  )}
                  <button
                    type="button"
                    className="builder-chat__external-fix-submit"
                    onClick={() => void submitExternalCircuitFix()}
                    disabled={!externalFixDraft.trim() || chatMutation.isPending || requestCycleActive || playgroundBuildPending || externalFixValidationPending || !!proposal}
                    data-testid="button-submit-external-circuit-fix"
                  >
                    {externalFixValidationPending ? 'Preparing preview…' : 'Preview replacement now'}
                  </button>
                  <p className="builder-chat__external-fix-note">User-supplied corrections are not subject to structural pass/fail checks. Review the preview before applying it; any saved lesson remains advisory.</p>
                </section>
              )}
            </>
          )}
          {aiUnavailable && (
            <div className="builder-chat__unavailable" role="status" data-testid="status-builder-ai-unavailable">
              <span><strong>Gemini is not configured.</strong> Your message and brief remain editable; AI requests may fail until a key is configured.</span>
            </div>
          )}
          {usageQuery.isError && (
            <div className="builder-chat__usage-error" role="status" data-testid="status-builder-usage-error">
              AI availability could not be checked. <button className="builder-chat__text-link" type="button" onClick={() => usageQuery.refetch()} data-testid="button-retry-usage-inline">Try again</button>
            </div>
          )}

          {proposal && (
            <section className="builder-chat__proposal" aria-label="Proposed circuit draft" data-testid="panel-builder-proposal">
              <div className="builder-chat__proposal-head">
                <div>
                  <p className="builder-chat__eyebrow">Staged proposal · review before applying</p>
                  <h3>{proposal.summary}</h3>
                </div>
                <button type="button" className="builder-chat__icon-link" aria-label="Discard proposal" onClick={discardProposal} disabled={reviewContinuationPending || visionReviewPending} data-testid="button-discard-proposal">
                  <X aria-hidden="true" />
                </button>
              </div>
              <div className="builder-chat__preview-toolbar">
                <span>{mayShowProposalPreview ? 'Schematic preview' : 'Preview hidden until a valid review candidate is returned'}</span>
                {mayShowProposalPreview && proposalSvg && (
                  <button
                    type="button"
                    className="builder-chat__rejected-preview-toggle builder-chat__preview-expand"
                    aria-haspopup="dialog"
                    aria-controls="dialog-builder-proposal-preview"
                    onClick={() => setProposalPreviewOpen(true)}
                    data-testid="button-expand-builder-proposal-preview"
                  >
                    <Maximize2 aria-hidden="true" />
                    Expand preview
                  </button>
                )}
              </div>
              <div className="builder-chat__preview" data-testid="preview-builder-proposal">
                {mayShowProposalPreview && proposalSvg
                  ? <div className="builder-chat__svg" dangerouslySetInnerHTML={{ __html: proposalSvg }} />
                  : <div className="builder-chat__preview-empty" data-testid="status-builder-preview-error">
                    {reviewSession
                      ? reviewSession.phase === 'ready'
                        ? 'Run the structural review first. The generated drawing remains hidden until Gemini returns a structurally valid candidate.'
                        : reviewSession.phase === 'findings'
                          ? 'The drawing stays hidden while findings are being sent back to Gemini.'
                          : 'Preview unavailable until the returned proposal can be rendered.' 
                      : 'Preview unavailable until the proposal is valid.'}
                  </div>}
              </div>
              {(!reviewSession || reviewSession.phase !== 'ready') && (
                <div className={`builder-chat__validation${displayedProposalValidation?.errors.length ? ' has-errors' : displayedProposalValidation?.warnings.length ? ' has-warnings' : ' is-valid'}`} data-testid="status-builder-validation">
                {displayedStructuralErrors.length > 0 && (
                  <div className="builder-chat__validation-group is-error">
                    <strong>Blocking pin or wire findings</strong>
                    <ul>{displayedStructuralErrors.map((item, index) => <li className="is-error" key={`structural-${index}`}>{item}</li>)}</ul>
                  </div>
                )}
                {displayedTopologyErrors.length > 0 && (
                  <div className="builder-chat__validation-group is-error">
                    <strong>Blocking circuit connection findings</strong>
                    <ul>{displayedTopologyErrors.map((item, index) => <li className="is-error" key={`topology-error-${index}`}>{item}</li>)}</ul>
                  </div>
                )}
                {isExternalCircuitFixProposal && (
                  <div className="builder-chat__validation-group">
                    <strong>No structural checks run on this user-supplied correction.</strong>
                  </div>
                )}
                {!isExternalCircuitFixProposal &&
                  !displayedStructuralErrors.length &&
                  !displayedTopologyErrors.length &&
                  !displayedTopologyWarnings.length &&
                  !displayedLayoutWarnings.length && (
                  <div className="builder-chat__validation-group">
                    {displayedProposalValidation ? <CheckCircle2 aria-hidden="true" /> : null}
                    <strong>{displayedProposalValidation
                      ? 'Pin and wire structure passed; no tested direct short was detected.'
                      : 'Structural findings are not available yet.'}</strong>
                  </div>
                )}
                {displayedTopologyWarnings.length > 0 && (
                  <div className="builder-chat__validation-group is-topology">
                    <strong>Circuit connection warnings</strong>
                    <ul>{displayedTopologyWarnings.map((item, index) => <li key={`topology-warning-${index}`}>{item}</li>)}</ul>
                  </div>
                )}
                {displayedLayoutWarnings.length > 0 && (
                  <div className="builder-chat__validation-group">
                    <strong>Pin, wire, and drawing findings</strong>
                    <ul>{displayedLayoutWarnings.map((item, index) => <li key={`layout-warning-${index}`}>{item}</li>)}</ul>
                  </div>
                )}
                {reviewSession?.phase === 'findings' && displayedProposalValidation && (
                  <details
                    className="builder-chat__playground-validation-output"
                    data-testid="details-full-circuitdraw-report"
                  >
                    <summary>Full CircuitDraw validation report</summary>
                    <pre>{JSON.stringify(displayedProposalValidation, null, 2)}</pre>
                  </details>
                )}
                {proposalError && <p>{proposalError}</p>}
                <p className="builder-chat__validation-disclaimer">{isExternalCircuitFixProposal
                  ? 'User-provided corrections are shown without structural pass/fail checks. Review them before applying.'
                  : 'Structural checks apply to AI-generated Build proposals only. They do not simulate the circuit or prove electrical correctness or safety.'}</p>
              </div>
              )}
              {!reviewSession && <div className="builder-chat__quality-review" data-testid="panel-proposal-quality-review">
                <strong>Intent and readability review</strong>
                {proposalQualityReview.kind === 'loading' && (
                  <div className="builder-chat__quality-review-loading">
                    <p role="status">{layoutRepairNotice || 'Studio is checking how well the draft matches your request and whether it is readable…'}</p>
                  </div>
                )}
                {proposalQualityReview.kind === 'cancelled' && (
                  <p role="status">Review stopped. Your proposal is unchanged.</p>
                )}
                {layoutRepairNotice && proposalQualityReview.kind !== 'loading' && (
                  <p className="builder-chat__quality-review-note" role="status">{layoutRepairNotice}</p>
                )}
                {proposalQualityReview.kind === 'skipped' && (
                  <p>{proposalQualityReview.reason === 'external-correction'
                    ? 'AI review was skipped so this user-supplied correction stays unchanged. Review it yourself before applying; structural pass/fail checks are not run on it.'
                    : 'AI review was skipped because blocking structural findings need attention first.'}</p>
                )}
                {proposalQualityReview.kind === 'unavailable' && (
                  <>
                    <p>AI review was unavailable. Check request fit and readability yourself. Retry the review before continuing with repair actions.</p>
                    {proposalQualityReview.fallbackReview?.readabilityWarnings.length ? (
                      <ul>
                        {proposalQualityReview.fallbackReview.readabilityWarnings.map((warning, index) => (
                          <li key={`proposal-review-fallback-${index}`}>{warning}</li>
                        ))}
                      </ul>
                    ) : null}
                    <button
                      type="button"
                      className="builder-chat__text-link"
                      onClick={retryProposalQualityReview}
                      data-testid="button-retry-proposal-review"
                    >
                      Retry AI review
                    </button>
                  </>
                )}
                {proposalQualityReview.kind === 'ready' && (
                  <>
                    {proposalQualityReview.review.commendations.length > 0 && (
                      <div className="builder-chat__quality-review-group is-positive">
                        <strong>What is working well</strong>
                        <ul>{proposalQualityReview.review.commendations.map((item, index) => <li key={`commendation-${index}`}>{item}</li>)}</ul>
                      </div>
                    )}
                    {proposalQualityReview.review.intentConcerns.length > 0 && (
                      <div className="builder-chat__quality-review-group">
                        <strong>Possible request mismatches</strong>
                        <ul>{proposalQualityReview.review.intentConcerns.map((item, index) => <li key={`intent-${index}`}>{item}</li>)}</ul>
                      </div>
                    )}
                    {proposalQualityReview.review.readabilityWarnings.length > 0 && (
                      <div className="builder-chat__quality-review-group is-layout">
                        <strong>Readability warnings</strong>
                        <ul>{proposalQualityReview.review.readabilityWarnings.map((item, index) => <li key={`readability-${index}`}>{item}</li>)}</ul>
                        <button
                          type="button"
                          className="builder-chat__text-link is-muted"
                          onClick={retryProposalLayout}
                          disabled={chatMutation.isPending || requestCycleActive || playgroundBuildPending}
                          data-testid="button-improve-proposal-layout"
                        >
                          Try layout improvement again
                        </button>
                      </div>
                    )}
                    {proposalQualityReview.review.unknowns.length > 0 && (
                      <div className="builder-chat__quality-review-group">
                        <strong>Unknowns to confirm</strong>
                        <ul>{proposalQualityReview.review.unknowns.map((item, index) => <li key={`unknown-${index}`}>{item}</li>)}</ul>
                      </div>
                    )}
                    {!proposalQualityReview.review.intentConcerns.length &&
                      !proposalQualityReview.review.readabilityWarnings.length &&
                      !proposalQualityReview.review.unknowns.length &&
                      !proposalQualityReview.review.commendations.length && (
                        <p>No specific request-fit or readability concerns were flagged.</p>
                      )}
                    <p className="builder-chat__quality-review-note">AI notes are advisory, not an electrical rules check or safety review.</p>
                    <p className="builder-chat__quality-review-note">
                      {proposalQualityReview.learningSaved
                        ? 'A private review note was saved for similar requests.'
                        : 'The review is complete, but its learning note was not saved.'}
                    </p>
                    {!proposalQualityReview.learningSaved && (
                      <button
                        type="button"
                        className="builder-chat__text-link"
                        onClick={retryProposalReviewLearning}
                        data-testid="button-retry-review-learning"
                      >
                        Retry saving review feedback
                      </button>
                    )}
                  </>
                )}
                {proposalQualityReview.kind === 'idle' && (
                  <p>Review not started.</p>
                )}
              </div>}
              {reviewSession && (
                <section
                  className="builder-chat__review-loop"
                  aria-label="CircuitSpec review loop"
                  data-testid="panel-circuitspec-review-loop"
                >
                  <div className="builder-chat__review-loop-heading">
                    <div>
                      <strong>Review this CircuitSpec</strong>
                      <span>
                        {reviewSession.phase === 'ready'
                          ? 'Ready for review'
                          : reviewSession.phase === 'findings'
                            ? 'CircuitDraw report'
                            : reviewSession.phase === 'visual-review'
                              ? 'Visual report available'
                              : 'Structural checks passed'}
                      </span>
                    </div>
                  </div>
                  <p className="builder-chat__review-loop-note">
                    CircuitDraw checks structure and connections. Groq Vision only comments on the drawing appearance. Neither is electrical simulation or safety certification.
                  </p>
                  <details className="builder-chat__review-goals">
                    <summary>Original request and design goals</summary>
                    <p>{reviewSession.originalRequest}</p>
                    {reviewSession.designBrief.goal && (
                      <p><strong>Goal:</strong> {reviewSession.designBrief.goal}</p>
                    )}
                    {reviewSession.designBrief.requirements.length > 0 && (
                      <ul>{reviewSession.designBrief.requirements.map((item, index) => <li key={`review-goal-${index}`}>{item}</li>)}</ul>
                    )}
                  </details>

                  {reviewSession.phase === 'ready' && (
                    <button
                      type="button"
                      className="builder-chat__review-primary"
                      onClick={readyForReview}
                      disabled={reviewContinuationPending || visionReviewPending || requestCycleActive}
                      data-testid="button-ready-for-review"
                    >
                      Ready for review
                    </button>
                  )}

                  {reviewSession.phase === 'findings' && (
                    <button
                      type="button"
                      className="builder-chat__review-primary"
                      onClick={() => void submitReviewReport()}
                      disabled={
                        !reviewSession.validation ||
                        reviewContinuationPending ||
                        visionReviewPending ||
                        requestCycleActive
                      }
                      data-testid="button-submit-report-to-gemini"
                    >
                      {reviewContinuationPending ? 'Gemini is editing…' : 'Submit report to Gemini'}
                    </button>
                  )}

                  {['preview', 'visual-review'].includes(reviewSession.phase) && (
                    <>
                      <button
                        type="button"
                        className="builder-chat__review-secondary"
                        onClick={() => void createReviewImage()}
                        disabled={!proposalSvg || reviewContinuationPending || visionReviewPending}
                        data-testid="button-create-review-image"
                      >
                        Create image
                      </button>
                      {reviewImageDataUrl && (
                        <div className="builder-chat__review-image">
                          <img src={reviewImageDataUrl} alt="Rendered CircuitSpec for optional visual review" />
                          <button
                            type="button"
                            className="builder-chat__review-secondary"
                            onClick={() => void submitVisionReview()}
                            disabled={reviewContinuationPending || visionReviewPending}
                            data-testid="button-send-image-to-groq"
                          >
                            {visionReviewPending ? 'Groq Vision is reviewing…' : 'Send image to Groq Vision'}
                          </button>
                        </div>
                      )}
                      {reviewSession.visionReview && (
                        <div className="builder-chat__vision-report" data-testid="panel-groq-vision-report">
                          <div className="builder-chat__vision-report-heading">
                            <strong>
                              {reviewSession.visionReview.verdict === 'good'
                                ? 'Visual review: looks good'
                                : reviewSession.visionReview.verdict === 'needs_improvement'
                                  ? 'Visual review: improvements suggested'
                                  : 'Visual review: uncertain'}
                            </strong>
                            {reviewSession.visionModel && <span>{reviewSession.visionModel}</span>}
                          </div>
                          <p>{reviewSession.visionReview.summary}</p>
                          <dl className="builder-chat__vision-scores">
                            {([
                              ['Readability', reviewSession.visionReview.scores.readability],
                              ['Layout and spacing', reviewSession.visionReview.scores.layout_and_spacing],
                              ['Electrical conventions', reviewSession.visionReview.scores.electrical_conventions],
                              ['Connection clarity', reviewSession.visionReview.scores.connection_clarity],
                              ['Overall finish', reviewSession.visionReview.scores.overall_finish],
                            ] as const).map(([label, score]) => (
                              <div key={label}><dt>{label}</dt><dd>{score}/5</dd></div>
                            ))}
                          </dl>
                          {reviewSession.visionReview.strengths.length > 0 && (
                            <div><strong>Strengths</strong><ul>{reviewSession.visionReview.strengths.map((item, index) => <li key={`vision-strength-${index}`}>{item}</li>)}</ul></div>
                          )}
                          {reviewSession.visionReview.findings.length > 0 && (
                            <div>
                              <strong>Visual findings</strong>
                              <ul>{reviewSession.visionReview.findings.map((item, index) => (
                                <li key={`vision-finding-${index}`}>
                                  <b>{item.severity} · {item.category}:</b> {item.observation}
                                  {item.recommendation && <span> Recommendation: {item.recommendation}</span>}
                                </li>
                              ))}</ul>
                            </div>
                          )}
                          {reviewSession.visionReview.uncertainties.length > 0 && (
                            <div><strong>Uncertainties</strong><ul>{reviewSession.visionReview.uncertainties.map((item, index) => <li key={`vision-uncertainty-${index}`}>{item}</li>)}</ul></div>
                          )}
                          <p className="builder-chat__review-loop-note">
                            This is visual feedback only. It does not override CircuitDraw findings or establish electrical correctness, simulation, or safety.
                          </p>
                          <button
                            type="button"
                            className="builder-chat__review-primary"
                            onClick={() => void submitReviewReport()}
                            disabled={reviewContinuationPending || visionReviewPending || requestCycleActive}
                            data-testid="button-send-report-to-gemini"
                          >
                            {reviewContinuationPending ? 'Gemini is editing…' : 'Send report to Gemini'}
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {(reviewContinuationPending || visionReviewPending) && (
                    <div className="builder-chat__review-pending" role="status" aria-live="polite">
                      {reviewContinuationPending
                        ? 'Gemini is working from the active CircuitSpec and the report above.'
                        : 'Groq Vision is reviewing the image you chose to send.'}
                      <button type="button" className="builder-chat__text-link" onClick={stopCircuitReview} data-testid="button-stop-circuit-review">Stop review</button>
                    </div>
                  )}
                  {(reviewLoopError || reviewImageError || reviewSession.visionError) && (
                    <p className="builder-chat__review-error" role="alert" data-testid="status-circuit-review-error">
                      {reviewLoopError || reviewImageError || reviewSession.visionError}
                    </p>
                  )}
                </section>
              )}
              <div className="builder-chat__proposal-actions">
                <button type="button" className="builder-chat__text-link is-muted" onClick={discardProposal} disabled={reviewContinuationPending || visionReviewPending} data-testid="button-discard-proposal-link">Discard</button>
                <button
                  type="button"
                  className="builder-chat__apply"
                  disabled={!proposalSvg || !reviewCanApply || reviewContinuationPending || proposalQualityReview.kind === 'loading' || repairLessonMutation.isPending}
                  onClick={() => applyProposal()}
                  data-testid="button-apply-proposal"
                >
                  <Check aria-hidden="true" /> {proposalQualityReview.kind === 'loading'
                    ? 'Reviewing…'
                    : isExternalCircuitFixProposal
                      ? 'Replace workbench with correction'
                      : 'Apply to workbench'}
                </button>
              </div>
              <p className="builder-chat__proposal-note">{isExternalCircuitFixProposal
                ? 'Applying replaces the current workbench drawing with this corrected CircuitSpec. No AI repair runs; a generalized lesson may already be available to all users. '
                : reviewSession
                  ? 'Apply is explicit and remains disabled until the returned proposal passes structural checks. Visual review is optional; its findings are advisory. If the workbench changed while this proposal was staged, a confirmation will be required.'
                : proposalRepairLesson
                  ? 'Applying this repair saves a reusable, generalized lesson when the correction can help other users. '
                  : ''}The workbench drawing stays unchanged until you choose. Structural checks block only AI-generated Build proposals; user-authored designs are not checked. Structural and AI reviews do not prove circuit behavior, component ratings, or safety.</p>
            </section>
          )}

          {repairLessonNotice && (
            <p
              className="builder-chat__repair-lesson-status"
              role="status"
              aria-live="polite"
              data-kind={repairLessonNotice.kind}
              data-testid="status-repair-lesson"
            >
              {repairLessonNotice.message}
            </p>
          )}
          <CircuitBuilderComposer
            key="circuit-builder-composer"
            ref={composerRef}
            draft={composerDraft}
            onDraftChange={setComposerDraft}
            mode={mode}
            isWorking={chatMutation.isPending || requestCycleActive}
            isExternalRequestPending={playgroundBuildPending}
            allowSendWhileWorking={false}
            briefEditing={briefEditing}
            hasProposal={!!proposal}
            hasUnappliedJsonEdits={hasUnappliedJsonEdits}
            activeKeyNumber={usageQuery.data?.activeKeyNumber}
            retryAttempt={retryAttempt}
            retryKind={retryKind}
            isHistoryLoading={!historyHydrated}
            onSubmitMessage={handleSubmitMessage}
            onStopWork={stopBuilderWork}
            isStoppingWork={isStoppingWork}
          />
        </div>

        <aside className="builder-chat__brief" aria-label="Design brief" data-testid="panel-builder-brief">
          <div className="builder-chat__brief-heading">
            <div><p className="builder-chat__eyebrow">Working notes</p><h3>Design brief</h3></div>
            {briefEditing
              ? <button className="builder-chat__text-link" type="button" onClick={() => setBriefEditing(false)} data-testid="button-cancel-edit-brief">Cancel</button>
              : <button className="builder-chat__text-link" type="button" onClick={editBrief} data-testid="button-edit-brief">{hasBrief ? 'Edit' : 'Add notes'}</button>}
          </div>
          <div className="builder-chat__brief-scroll" data-testid="scroll-builder-brief">
            <p className="builder-chat__brief-help">This is the circuit’s running brief: its goal, requirements, assumptions, and unanswered questions. The AI uses it to stay on track; saved edits are preserved while it adds new details.</p>
            {briefEditing ? (
              <div className="builder-chat__brief-editor">
                <label htmlFor="builder-brief-goal">Goal</label>
                <textarea id="builder-brief-goal" value={briefGoalDraft} maxLength={1000} rows={3} onChange={(event) => setBriefGoalDraft(event.target.value)} data-testid="input-builder-brief-goal" placeholder="What should the circuit do?" />
                <label htmlFor="builder-brief-requirements">Requirements <span>one per line</span></label>
                <textarea id="builder-brief-requirements" value={briefRequirementsDraft} maxLength={3600} rows={3} onChange={(event) => setBriefRequirementsDraft(event.target.value)} data-testid="input-builder-brief-requirements" placeholder="Supply, parts, constraints…" />
                <label htmlFor="builder-brief-assumptions">Assumptions <span>one per line</span></label>
                <textarea id="builder-brief-assumptions" value={briefAssumptionsDraft} maxLength={3600} rows={3} onChange={(event) => setBriefAssumptionsDraft(event.target.value)} data-testid="input-builder-brief-assumptions" placeholder="Choices the AI is treating as tentative…" />
                <label htmlFor="builder-brief-open-questions">Open questions <span>one per line</span></label>
                <textarea id="builder-brief-open-questions" value={briefOpenQuestionsDraft} maxLength={3600} rows={3} onChange={(event) => setBriefOpenQuestionsDraft(event.target.value)} data-testid="input-builder-brief-open-questions" placeholder="Details still to decide…" />
                <button className="builder-chat__brief-save" type="button" onClick={saveBrief} data-testid="button-save-brief">Save notes</button>
              </div>
            ) : hasBrief ? (
              <div className="builder-chat__brief-content" data-testid="status-builder-brief">
                {saved.brief.goal && <div className="builder-chat__brief-block"><span>Goal</span><p>{saved.brief.goal}</p></div>}
                {saved.brief.requirements.length > 0 && <BriefList title="Requirements" items={saved.brief.requirements} />}
                {saved.brief.assumptions.length > 0 && <BriefList title="Assumptions" items={saved.brief.assumptions} />}
                {saved.brief.openQuestions.length > 0 && <BriefList title="Open questions" items={saved.brief.openQuestions} />}
              </div>
            ) : (
              <div className="builder-chat__brief-empty" data-testid="status-builder-brief-empty">
                <button type="button" className="builder-chat__text-link" onClick={editBrief} data-testid="button-add-brief">Add a starting note</button>
              </div>
            )}
          </div>
          <div className="builder-chat__brief-footer">
            <p>{!historyHydrated
              ? 'Loading your account history…'
              : historySaveError
                ? 'Only this device is up to date until sync succeeds.'
                : historySyncMutation.isPending
                  ? 'Saving to your account…'
                  : 'Available on any device you sign in to'}</p>
          </div>
        </aside>
      </div>
      <ComponentLibraryDialog
        open={componentLibraryOpen}
        onOpenChange={setComponentLibraryOpen}
        onSelect={prepareComponentPrompt}
      />
      <Dialog
        open={applyChangedWorkbenchOpen}
        onOpenChange={setApplyChangedWorkbenchOpen}
      >
        <DialogContent className="builder-chat__clear-dialog" data-testid="dialog-replace-changed-workbench">
          <DialogHeader>
            <DialogTitle className="builder-chat__clear-title">Replace the changed workbench?</DialogTitle>
            <DialogDescription className="builder-chat__clear-description">
              The active workbench changed after this proposal was staged
              {hasUnappliedJsonEdits ? ', or it contains unapplied JSON edits' : ''}. Applying will replace those changes with the staged CircuitSpec. Cancel to keep the workbench as it is.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="builder-chat__clear-footer">
            <button
              type="button"
              className="builder-chat__clear-cancel"
              onClick={() => setApplyChangedWorkbenchOpen(false)}
              data-testid="button-cancel-replace-workbench"
            >
              Cancel
            </button>
            <button
              type="button"
              className="builder-chat__clear-confirm"
              onClick={() => {
                setApplyChangedWorkbenchOpen(false);
                applyProposal(true);
              }}
              data-testid="button-confirm-replace-workbench"
            >
              Replace workbench
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!historyDeleteTarget}
        onOpenChange={(open) => {
          if (!open && !historyDeleteMutation.isPending) {
            setHistoryDeleteTarget(null);
            setHistoryDeleteError('');
          }
        }}
      >
        <DialogContent className="builder-chat__clear-dialog">
          <DialogHeader>
            <DialogTitle className="builder-chat__clear-title">Delete saved conversation?</DialogTitle>
            <DialogDescription className="builder-chat__clear-description">
              {historySyncMutation.isPending && 'Wait for the account sync to finish. '}
              {historyDeleteTarget?.id === activeSessionId
                ? 'Deletes this chat and its notes. Your schematic stays unchanged.'
                : 'Deletes this chat and its notes. Your current work stays unchanged.'}
            </DialogDescription>
          </DialogHeader>
          {historyDeleteError && <p className="builder-chat__history-error" role="alert" data-testid="status-delete-builder-history-error">{historyDeleteError}</p>}
          <DialogFooter className="builder-chat__clear-footer">
            <button
              type="button"
              className="builder-chat__clear-cancel"
              onClick={() => { setHistoryDeleteTarget(null); setHistoryDeleteError(''); }}
              disabled={historyDeleteMutation.isPending}
              data-testid="button-cancel-delete-builder-history"
            >
              Cancel
            </button>
            <button
              type="button"
              className="builder-chat__clear-confirm"
              onClick={() => void deleteHistorySession()}
              disabled={historyDeleteMutation.isPending || historySyncMutation.isPending || chatMutation.isPending || requestCycleActive || playgroundBuildPending}
              data-testid="button-confirm-delete-builder-history"
            >
              {historyDeleteMutation.isPending ? 'Deleting…' : 'Delete conversation'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {rejectedProposalSpec && (
        <Dialog open={rejectedPreviewOpen} onOpenChange={setRejectedPreviewOpen}>
          <DialogContent
            id="dialog-rejected-proposal-preview"
            className="easyeda-sheet-dialog"
            data-testid="dialog-rejected-proposal-preview"
          >
            <DialogHeader className="easyeda-sheet-header">
              <DialogTitle className="easyeda-sheet-title">{rejectedProposalSpec.title}</DialogTitle>
              <DialogDescription className="easyeda-sheet-description">
                Failed checks. Preview only; not applied.
              </DialogDescription>
            </DialogHeader>
            <div
              className="easyeda-sheet-body builder-chat__rejected-preview-modal-body"
              role="region"
              aria-label="Rejected schematic preview"
              tabIndex={0}
            >
              {rejectedProposalSvg
                ? <div className="builder-chat__svg" dangerouslySetInnerHTML={{ __html: rejectedProposalSvg }} />
                : <p className="builder-chat__rejected-preview-empty">This schematic could not be rendered yet.</p>}
            </div>
            <div className="easyeda-sheet-footer builder-chat__rejected-preview-modal-footer">
              <span>Needs repair · preview only</span>
              <button type="button" className="quiet-button" onClick={() => setRejectedPreviewOpen(false)}>
                Close preview
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {proposal && proposalSvg && (
        <Dialog open={proposalPreviewOpen} onOpenChange={setProposalPreviewOpen}>
          <DialogContent
            id="dialog-builder-proposal-preview"
            className="easyeda-sheet-dialog builder-chat__proposal-preview-dialog"
            data-testid="dialog-builder-proposal-preview"
          >
            <DialogHeader className="easyeda-sheet-header">
              <DialogTitle className="easyeda-sheet-title">{proposal.summary}</DialogTitle>
              <DialogDescription className="easyeda-sheet-description">
                Expanded view of the staged proposal. Nothing changes until you apply it.
              </DialogDescription>
            </DialogHeader>
            <div
              className="easyeda-sheet-body builder-chat__rejected-preview-modal-body builder-chat__proposal-preview-modal-body"
              role="region"
              aria-label="Expanded schematic preview"
              tabIndex={0}
              data-testid="preview-expanded-builder-proposal"
            >
              <div className="builder-chat__svg" dangerouslySetInnerHTML={{ __html: proposalSvg }} />
            </div>
            <div className="easyeda-sheet-footer builder-chat__rejected-preview-modal-footer">
              <span>Staged proposal · not applied</span>
              <button type="button" className="quiet-button" onClick={() => setProposalPreviewOpen(false)}>
                Close preview
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      <Dialog open={clearChatOpen} onOpenChange={setClearChatOpen}>
        <DialogContent className="builder-chat__clear-dialog">
          <DialogHeader>
            <DialogTitle className="builder-chat__clear-title">Clear this chat?</DialogTitle>
            <DialogDescription className="builder-chat__clear-description">
              Deletes chat messages and notes. Your schematic stays unchanged.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="builder-chat__clear-footer">
            <button type="button" className="builder-chat__clear-cancel" onClick={() => setClearChatOpen(false)} data-testid="button-cancel-clear-builder-chat">
              Cancel
            </button>
            <button type="button" className="builder-chat__clear-confirm" onClick={clearCurrentConversation} data-testid="button-confirm-clear-builder-chat">
              Clear chat
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {appliedProposalFeedback &&
        schematicFeedbackHost &&
        currentSpecSignature === appliedProposalFeedback.specSignature &&
        createPortal(
          <CircuitBuilderFeedback
            circuitTitle={appliedProposalFeedback.circuitTitle}
            requestSummary={appliedProposalFeedback.requestSummary}
            onSave={saveProposalFeedback}
            onRevise={(reason, details) => {
              void reviseProposalFromFeedback(reason, details);
            }}
          />,
          schematicFeedbackHost,
          String(appliedProposalFeedback.id),
        )}
    </section>
  );
}

function BriefList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="builder-chat__brief-block">
      <span>{title}</span>
      <ul>{items.map((item, index) => <li key={`${title}-${index}`} data-testid={`item-builder-brief-${title.toLowerCase().replace(/\s+/g, '-')}-${index}`}>{item}</li>)}</ul>
    </div>
  );
}

export default CircuitBuilderChat;
