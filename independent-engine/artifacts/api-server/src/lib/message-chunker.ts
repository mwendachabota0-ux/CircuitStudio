import type { ChatMessage } from "@workspace/api-zod";

export const MAX_PROVIDER_MESSAGE_CHUNK_LENGTH = 12_000;

function findPreferredBoundary(
  content: string,
  start: number,
  end: number,
): number {
  const minimum = start + Math.floor((end - start) * 0.65);
  const paragraph = content.lastIndexOf("\n\n", end - 2);
  if (paragraph >= minimum) {
    return paragraph + 2;
  }

  const newline = content.lastIndexOf("\n", end - 1);
  if (newline >= minimum) {
    return newline + 1;
  }

  const sentence = content.lastIndexOf(". ", end - 1);
  if (sentence >= minimum) {
    return sentence + 2;
  }

  const whitespace = content.lastIndexOf(" ", end - 1);
  if (whitespace >= minimum) {
    return whitespace + 1;
  }

  return end;
}

export function splitMessageWithoutLoss(
  content: string,
  maxChunkLength = MAX_PROVIDER_MESSAGE_CHUNK_LENGTH,
): string[] {
  if (!Number.isInteger(maxChunkLength) || maxChunkLength < 2) {
    throw new Error("Message chunk length must be an integer of at least two.");
  }

  const chunks: string[] = [];
  let start = 0;
  while (start < content.length) {
    let end = Math.min(start + maxChunkLength, content.length);
    if (end < content.length) {
      end = findPreferredBoundary(content, start, end);
      if (
        end > start &&
        /[\uD800-\uDBFF]/.test(content.charAt(end - 1)) &&
        /[\uDC00-\uDFFF]/.test(content.charAt(end))
      ) {
        end -= 1;
      }
    }

    chunks.push(content.slice(start, end));
    start = end;
  }

  return chunks;
}

export function splitLatestUserMessage(
  messages: ChatMessage[],
): ChatMessage[] {
  const latest = messages.at(-1);
  if (!latest || latest.role !== "user") {
    return messages;
  }

  const chunks = splitMessageWithoutLoss(latest.content);
  if (chunks.length === 1) {
    return messages;
  }

  return [
    ...messages.slice(0, -1),
    ...chunks.map((content) => ({ ...latest, content })),
  ];
}
