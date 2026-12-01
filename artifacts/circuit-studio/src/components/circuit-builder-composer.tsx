import {
  forwardRef,
  useImperativeHandle,
  useRef,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import type { AiKeyUsageActivity } from '@workspace/api-client-react';
import { LoaderCircle, RotateCcw, Send, Square } from 'lucide-react';
import type { BuildRetryKind } from '../lib/circuit-build-retry';
import { shouldClearSubmittedDraft } from '../lib/circuit-build-retry';

type ChatMode = 'chat' | 'build';

function formatKeySequence(keyNumbers: number[]): string {
  const runs = keyNumbers.reduce<Array<{ keyNumber: number; count: number }>>(
    (result, keyNumber) => {
      const last = result.at(-1);
      if (last?.keyNumber === keyNumber) last.count += 1;
      else result.push({ keyNumber, count: 1 });
      return result;
    },
    [],
  );
  return runs
    .map(({ keyNumber, count }) => `#${keyNumber}${count > 1 ? ` ×${count}` : ''}`)
    .join(' → ');
}

export type CircuitBuilderComposerHandle = {
  getDraftRevision: () => number;
  setDraft: (value: string) => void;
  clearDraftIfUnchanged: (revisionAtStart: number, submittedText: string) => void;
};

type CircuitBuilderComposerProps = {
  draft: string;
  onDraftChange: (value: string) => void;
  mode: ChatMode;
  hasDesignBriefNotes: boolean;
  isWorking: boolean;
  canRetry: boolean;
  resendMessage?: string;
  isExternalRequestPending?: boolean;
  allowSendWhileWorking?: boolean;
  briefEditing: boolean;
  hasProposal: boolean;
  hasUnappliedJsonEdits: boolean;
  activeKeyNumber?: number;
  recentKeyActivity?: AiKeyUsageActivity[];
  retryAttempt: number;
  retryKind: BuildRetryKind | null;
  isHistoryLoading: boolean;
  onSubmitMessage: (content: string, draftRevisionAtStart: number) => void | Promise<void>;
  onRetry: () => void;
  onStopWork: () => void;
  isStoppingWork: boolean;
};

const CircuitBuilderComposer = forwardRef<
  CircuitBuilderComposerHandle,
  CircuitBuilderComposerProps
>(function CircuitBuilderComposer({
  draft,
  onDraftChange,
  mode,
  hasDesignBriefNotes,
  isWorking,
  canRetry,
  resendMessage,
  isExternalRequestPending = false,
  allowSendWhileWorking = false,
  briefEditing,
  hasProposal,
  hasUnappliedJsonEdits,
  activeKeyNumber,
  recentKeyActivity = [],
  retryAttempt,
  retryKind,
  isHistoryLoading,
  onSubmitMessage,
  onRetry,
  onStopWork,
  isStoppingWork,
}, ref) {
  const draftRevisionRef = useRef(0);
  const retryWithoutDraft = canRetry &&
    draft.trim().length === 0 &&
    !isWorking &&
    !isExternalRequestPending &&
    !isHistoryLoading;
  const isResendingInterruptedRequest = Boolean(
    resendMessage &&
      canRetry &&
      !isWorking &&
      !isExternalRequestPending &&
      !isHistoryLoading &&
      (!draft.trim() || draft.trim() === resendMessage.trim()),
  );
  const canSend = (draft.trim().length > 0 || retryWithoutDraft) &&
    (!isWorking || allowSendWhileWorking) &&
    !isExternalRequestPending &&
    !isHistoryLoading &&
    (mode !== 'build' || hasDesignBriefNotes) &&
    !hasProposal &&
    !briefEditing &&
    !hasUnappliedJsonEdits;

  useImperativeHandle(ref, () => ({
    getDraftRevision: () => draftRevisionRef.current,
    setDraft: (value) => {
      draftRevisionRef.current += 1;
      onDraftChange(value);
    },
    clearDraftIfUnchanged: (revisionAtStart, submittedText) => {
      if (shouldClearSubmittedDraft(
          revisionAtStart,
          draftRevisionRef.current,
          draft,
          submittedText,
        )) onDraftChange('');
    },
  }), [draft, onDraftChange]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const content = draft.trim();
    if (!canSend) return;
    if (isResendingInterruptedRequest || retryWithoutDraft) {
      onRetry();
      return;
    }
    if (!content) return;
    await onSubmitMessage(content, draftRevisionRef.current);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    if (event.key === 'Enter' && !event.shiftKey && canSend) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const composerHint = isHistoryLoading
    ? 'Loading history…'
    : isExternalRequestPending
      ? import.meta.env.DEV
        ? 'Waiting for Playground Gemini…'
        : 'Preparing your circuit…'
      : isWorking
        ? allowSendWhileWorking
          ? 'Chat while your drawing is being fixed'
          : 'Draft a follow-up while Studio works'
        : briefEditing
          ? 'Save or cancel notes first'
        : mode === 'build' && !hasDesignBriefNotes
          ? 'Add a note to Working Notes to enable Build'
          : hasProposal
            ? 'Review or discard the proposal first'
            : hasUnappliedJsonEdits
              ? 'Apply your JSON edit first'
              : mode === 'chat'
                ? 'Enter to send · Shift+Enter for newline'
                : 'Review the proposal; it won’t apply itself.';

  const sendLabel = isHistoryLoading
    ? 'Loading'
    : isExternalRequestPending
      ? 'Waiting'
    : isWorking
    ? allowSendWhileWorking
      ? 'Send chat'
      : retryAttempt > 0
        ? import.meta.env.DEV
          ? retryKind === 'repair' ? 'Repairing' : 'Retrying'
          : 'Working'
        : 'Thinking'
    : isResendingInterruptedRequest
      ? 'Resend'
    : retryWithoutDraft
      ? 'Retry'
    : 'Send';
  const keyActivity = recentKeyActivity.find((activity) => activity.status === 'running')
    ?? recentKeyActivity[0];
  const attemptedKeys = keyActivity
    ? formatKeySequence(keyActivity.attemptedKeyNumbers)
    : '';
  const usedKeys = keyActivity
    ? formatKeySequence(keyActivity.usedKeyNumbers)
    : '';
  const failedKeys = keyActivity
    ? formatKeySequence(keyActivity.failedKeyNumbers)
    : '';
  const keyActivityLabel = keyActivity
    ? keyActivity.status === 'running'
      ? keyActivity.currentKeyNumber === null
        ? attemptedKeys
          ? `Keys ${attemptedKeys}`
          : 'Preparing key'
        : keyActivity.attemptedKeyNumbers.length > 1
          ? `Using #${keyActivity.currentKeyNumber} · ${attemptedKeys}`
          : `Using #${keyActivity.currentKeyNumber}`
      : keyActivity.failedKeyNumbers.length > 0 && keyActivity.usedKeyNumbers.length === 0
        ? `Failed ${failedKeys || attemptedKeys || 'AI request'}`
        : keyActivity.attemptedKeyNumbers.length > 1
          ? `Tried ${attemptedKeys}${usedKeys ? ` · used ${usedKeys}` : ''}`
          : usedKeys
            ? `Used ${usedKeys}`
            : `Key #${activeKeyNumber}`
    : `Key #${activeKeyNumber}`;
  const keyActivityDescription = keyActivity
    ? [
        keyActivity.status === 'running' && keyActivity.currentKeyNumber !== null
          ? `Currently trying key #${keyActivity.currentKeyNumber}.`
          : null,
        attemptedKeys ? `Attempted keys: ${attemptedKeys}.` : null,
        usedKeys ? `Keys that returned a response: ${usedKeys}.` : null,
        failedKeys ? `Keys that failed: ${failedKeys}.` : null,
        `Request status: ${keyActivity.status}.`,
      ].filter(Boolean).join(' ')
    : 'Current selected AI key number.';

  return (
    <form className="builder-chat__composer" onSubmit={handleSubmit} data-testid="form-builder-message">
      <label className="builder-chat__sr-only" htmlFor="builder-chat-input">Message the circuit builder</label>
      <textarea
        id="builder-chat-input"
        value={draft}
        maxLength={10000}
        disabled={isExternalRequestPending}
        onChange={(event) => {
          draftRevisionRef.current += 1;
          onDraftChange(event.target.value);
        }}
        onKeyDown={handleKeyDown}
        placeholder={mode === 'chat' ? 'Describe what you are trying to make…' : 'What should we add or change?'}
        rows={2}
        autoComplete="off"
        data-testid="input-builder-message"
      />
      <div className="builder-chat__composer-foot">
        <span>{composerHint}</span>
        <div className="builder-chat__composer-controls">
          {import.meta.env.DEV && activeKeyNumber !== undefined && (
            <span
              className="builder-chat__active-key"
              aria-label={keyActivityDescription}
              title={keyActivityDescription}
              data-status={keyActivity?.status ?? 'idle'}
              data-testid="badge-active-ai-key"
            >
              {keyActivityLabel}
            </span>
          )}
          {isWorking && (
            <button
              type="button"
              className="builder-chat__stop-button"
              onClick={onStopWork}
              disabled={isStoppingWork}
              aria-label="Stop AI work"
              title="Stops chat or drawing work without stopping the separate review."
              data-testid="button-stop-builder-work"
            >
              <Square aria-hidden="true" />
              <span>{isStoppingWork ? 'Stopping…' : 'Stop'}</span>
            </button>
          )}
          <button
            type="submit"
            disabled={!canSend}
            aria-label={
              isResendingInterruptedRequest
                ? 'Resend saved message'
                : retryWithoutDraft
                  ? 'Retry AI request'
                  : 'Send message'
            }
            data-testid={
              isResendingInterruptedRequest
                ? 'button-resend-builder-message'
                : retryWithoutDraft
                  ? 'button-retry-builder-message'
                  : 'button-send-builder-message'
            }
          >
            {isResendingInterruptedRequest || retryWithoutDraft
              ? <RotateCcw aria-hidden="true" />
              : isWorking && !allowSendWhileWorking
              ? <LoaderCircle className="is-spinning" aria-hidden="true" />
              : <Send aria-hidden="true" />}
            <span>{sendLabel}</span>
          </button>
        </div>
      </div>
    </form>
  );
});

CircuitBuilderComposer.displayName = 'CircuitBuilderComposer';

export default CircuitBuilderComposer;
