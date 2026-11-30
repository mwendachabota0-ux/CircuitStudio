import type { CircuitBuildChatInput } from '@workspace/api-client-react';

const MAX_HISTORY_CONTENT_LENGTH = 3_000;
const MAX_HISTORY_ITEMS = 8;

function compactHistoryContent(content: string): string {
  if (content.length <= MAX_HISTORY_CONTENT_LENGTH) return content;

  const marker = '\n[Earlier context shortened to fit the builder request.]\n';
  const remainingLength = MAX_HISTORY_CONTENT_LENGTH - marker.length;
  const leadingLength = Math.floor(remainingLength / 2);
  const trailingLength = remainingLength - leadingLength;
  return `${content.slice(0, leadingLength)}${marker}${content.slice(-trailingLength)}`;
}

export function normalizeCircuitBuildRequest(
  request: CircuitBuildChatInput,
): CircuitBuildChatInput {
  if (!request.history) return request;

  return {
    ...request,
    history: request.history.slice(-MAX_HISTORY_ITEMS).map(({ role, content }) => ({
      role,
      content: compactHistoryContent(content),
    })),
  };
}

export function shouldClearSubmittedDraft(
  draftRevisionAtStart: number,
  currentDraftRevision: number,
  currentDraft: string,
  submittedMessage: string,
): boolean {
  return currentDraftRevision === draftRevisionAtStart &&
    currentDraft.trim() === submittedMessage;
}
