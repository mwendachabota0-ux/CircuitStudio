import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListCircuitBuilderMemoriesQueryKey,
  getListCircuitBuilderSharedReviewInsightsQueryKey,
  useClearCircuitBuilderMemories,
  useDeleteCircuitBuilderMemory,
  useListCircuitBuilderMemories,
  useListCircuitBuilderSharedReviewInsights,
  useUpdateCircuitBuilderMemory,
} from '@workspace/api-client-react';
import type {
  CircuitBuilderMemory,
  CircuitBuilderSharedReviewInsight,
} from '@workspace/api-client-react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CircleHelp } from 'lucide-react';

const categoryLabels: Record<CircuitBuilderMemory['category'], string> = {
  'work-style': 'How you like to work',
  'design-decision': 'Circuit decision',
  'past-context': 'Project context',
  'repair-lesson': 'Drawing note',
  'design-feedback': 'Proposal feedback',
};

export type CircuitBuilderMemoryImportStatus = {
  kind: 'idle' | 'loading' | 'done' | 'error';
  learnedCount?: number;
  conversationCount?: number;
};

type CircuitBuilderMemoryDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  historyImportStatus: CircuitBuilderMemoryImportStatus;
  onRetryHistoryImport: () => void;
};

export function CircuitBuilderMemoryDialog({
  open,
  onOpenChange,
  historyImportStatus,
  onRetryHistoryImport,
}: CircuitBuilderMemoryDialogProps) {
  const queryClient = useQueryClient();
  const memoriesQuery = useListCircuitBuilderMemories({
    query: {
      queryKey: getListCircuitBuilderMemoriesQueryKey(),
      enabled: open,
    },
  });
  const sharedInsightsQuery = useListCircuitBuilderSharedReviewInsights({
    query: {
      queryKey: getListCircuitBuilderSharedReviewInsightsQueryKey(),
      enabled: open,
      refetchOnMount: 'always',
    },
  });
  const updateMutation = useUpdateCircuitBuilderMemory();
  const deleteMutation = useDeleteCircuitBuilderMemory();
  const clearMutation = useClearCircuitBuilderMemories();
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const [actionError, setActionError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const helpTriggerRef = useRef<HTMLButtonElement>(null);
  const helpContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!helpOpen) return;

    const closeHelpWhenClickingOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        helpContentRef.current?.contains(target) ||
        helpTriggerRef.current?.contains(target)
      ) {
        return;
      }

      setHelpOpen(false);
    };

    document.addEventListener('pointerdown', closeHelpWhenClickingOutside);
    return () =>
      document.removeEventListener('pointerdown', closeHelpWhenClickingOutside);
  }, [helpOpen]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setHelpOpen(false);
    onOpenChange(nextOpen);
  };

  const refreshMemories = async () => {
    await queryClient.invalidateQueries({
      queryKey: getListCircuitBuilderMemoriesQueryKey(),
    });
  };

  const saveMemory = async (memory: CircuitBuilderMemory) => {
    const content = (drafts[memory.id] ?? memory.content).trim();
    if (!content) return;
    setActionError('');
    try {
      await updateMutation.mutateAsync({ id: memory.id, data: { content } });
      setDrafts((current) => {
        const next = { ...current };
        delete next[memory.id];
        return next;
      });
      await refreshMemories();
    } catch (saveError) {
      setActionError(import.meta.env.DEV && saveError instanceof Error
        ? saveError.message
        : 'Could not save memory. Try again.');
    }
  };

  const removeMemory = async (id: number) => {
    setActionError('');
    try {
      await deleteMutation.mutateAsync({ id });
      setDrafts((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      await refreshMemories();
    } catch (removeError) {
      setActionError(import.meta.env.DEV && removeError instanceof Error
        ? removeError.message
        : 'Could not remove memory. Try again.');
    }
  };

  const removeAllMemories = async () => {
    setActionError('');
    try {
      await clearMutation.mutateAsync();
      setDrafts({});
      setConfirmClear(false);
      await refreshMemories();
    } catch (clearError) {
      setActionError(import.meta.env.DEV && clearError instanceof Error
        ? clearError.message
        : 'Could not clear memories. Try again.');
    }
  };

  const busy =
    updateMutation.isPending ||
    deleteMutation.isPending ||
    clearMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="builder-memory-dialog">
        <DialogHeader>
          <div className="builder-memory-dialog__title-row">
            <DialogTitle>Saved memories</DialogTitle>
            <button
              type="button"
              className="builder-memory-dialog__help-trigger"
              ref={helpTriggerRef}
              aria-label="About saved memories"
              aria-expanded={helpOpen}
              aria-controls="builder-memory-help"
              onClick={() => setHelpOpen((isOpen) => !isOpen)}
              data-testid="button-memory-help"
            >
              <CircleHelp aria-hidden="true" />
            </button>
          </div>
          {helpOpen && (
            <div
              id="builder-memory-help"
              className="builder-memory-dialog__help-content"
              ref={helpContentRef}
              role="note"
              aria-label="Saved memory details"
              data-testid="memory-help"
            >
              <p>Saved notes are separate from your chat history.</p>
              <p>Proposal feedback and AI review notes are private to this account and may guide similar future requests. Edit or remove them here.</p>
              <p>General drawing guidance may be shared after repeated feedback; it excludes your circuit and request.</p>
              <p>Chat history is saved to your account and is not shared as drawing guidance.</p>
            </div>
          )}
        </DialogHeader>

        {historyImportStatus.kind === 'loading' && (
          <p className="builder-memory-dialog__empty" role="status">
            Updating memories…
          </p>
        )}
        {historyImportStatus.kind === 'done' && (
          <p className="builder-memory-dialog__empty" role="status">
            {historyImportStatus.learnedCount === undefined
              ? 'Memories are up to date.'
              : historyImportStatus.learnedCount === 0
                ? 'No new memories.'
                : `Added ${historyImportStatus.learnedCount} memor${historyImportStatus.learnedCount === 1 ? 'y' : 'ies'}.`}
          </p>
        )}
        {historyImportStatus.kind === 'error' && (
          <p className="builder-memory-dialog__error" role="alert">
            Could not update memories. Your saved memories are unchanged.{' '}
            <button
              type="button"
              onClick={onRetryHistoryImport}
            >
              Try again
            </button>
          </p>
        )}

        {actionError && <p className="builder-memory-dialog__error" role="alert">{actionError}</p>}
        {memoriesQuery.isLoading && (
          <p className="builder-memory-dialog__empty" role="status">Loading memories…</p>
        )}
        {memoriesQuery.isError && (
          <p className="builder-memory-dialog__error" role="alert">
            {import.meta.env.DEV && memoriesQuery.error instanceof Error
              ? memoriesQuery.error.message
              : 'Could not load memories. Reopen to try again.'}
          </p>
        )}
        {memoriesQuery.data?.length === 0 && !memoriesQuery.isLoading && (
          <p className="builder-memory-dialog__empty">
            No saved memories yet.
          </p>
        )}

        {!!memoriesQuery.data?.length && (
          <div className="builder-memory-dialog__list">
            {memoriesQuery.data.map((memory) => {
              const draft = drafts[memory.id] ?? memory.content;
              const changed = draft.trim() !== memory.content;
              return (
                <article className="builder-memory-dialog__item" key={memory.id}>
                  <div className="builder-memory-dialog__item-heading">
                    <span>{categoryLabels[memory.category]}</span>
                  </div>
                  <textarea
                    aria-label={`Edit ${categoryLabels[memory.category].toLowerCase()}`}
                    value={draft}
                    maxLength={300}
                    rows={3}
                    onChange={(event) => setDrafts((current) => ({
                      ...current,
                      [memory.id]: event.target.value,
                    }))}
                    disabled={busy}
                  />
                  <div className="builder-memory-dialog__item-actions">
                    <button
                      type="button"
                      onClick={() => void saveMemory(memory)}
                      disabled={busy || !changed || !draft.trim()}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="is-danger"
                      onClick={() => void removeMemory(memory.id)}
                      disabled={busy}
                    >
                      Remove
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <section className="builder-memory-dialog__shared" aria-labelledby="shared-review-insights-title">
          <div className="builder-memory-dialog__shared-heading">
            <h3 id="shared-review-insights-title">Shared drawing guidance</h3>
            <p>General suggestions that can help improve future drawings.</p>
          </div>
          {sharedInsightsQuery.isLoading && (
            <p className="builder-memory-dialog__empty" role="status">
              Loading shared guidance…
            </p>
          )}
          {sharedInsightsQuery.isError && (
            <p className="builder-memory-dialog__error" role="alert">
              {import.meta.env.DEV && sharedInsightsQuery.error instanceof Error
                ? sharedInsightsQuery.error.message
                : 'Could not load shared guidance. Reopen to try again.'}
            </p>
          )}
          {sharedInsightsQuery.data?.length === 0 && !sharedInsightsQuery.isLoading && (
            <p className="builder-memory-dialog__empty">
              {import.meta.env.DEV
                ? 'No shared drawing guidance has reached the review threshold yet.'
                : 'No shared drawing guidance yet.'}
            </p>
          )}
          {!!sharedInsightsQuery.data?.length && (
            <div className="builder-memory-dialog__shared-list">
              {sharedInsightsQuery.data.map((insight: CircuitBuilderSharedReviewInsight) => (
                <article
                  className="builder-memory-dialog__shared-item"
                  key={`${insight.kind}:${insight.content}`}
                >
                  <div className="builder-memory-dialog__shared-meta">
                    <span>{insight.kind === 'commendation' ? 'Commendation' : 'Drawing lesson'}</span>
                    {import.meta.env.DEV && <span>Seen in {insight.reviewCount} reviews</span>}
                  </div>
                  <p>{insight.content}</p>
                </article>
              ))}
            </div>
          )}
        </section>

        <DialogFooter className="builder-memory-dialog__footer">
          {memoriesQuery.data && memoriesQuery.data.length > 0 && (
            confirmClear ? (
              <div className="builder-memory-dialog__clear-confirm" role="alert">
                <span>Delete all saved memories?</span>
                <button type="button" className="is-danger" onClick={() => void removeAllMemories()} disabled={busy}>
                  Delete all
                </button>
                <button type="button" onClick={() => setConfirmClear(false)} disabled={busy}>
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="builder-memory-dialog__clear"
                onClick={() => setConfirmClear(true)}
                disabled={busy}
              >
                Clear all memories
              </button>
            )
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
