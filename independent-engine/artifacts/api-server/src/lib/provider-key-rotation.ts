export function isShortWindowRateLimit(message: string): boolean {
  return /\b(?:tokens?|requests?)\s+per\s+minute\b|\b(?:tpm|rpm)\b/i.test(message);
}

export async function runWithRotatingKeys<T>(
  keys: string[],
  startIndex: number,
  operation: (key: string) => Promise<T>,
  shouldRotate: (error: unknown) => boolean,
  onRetry: (nextAttempt: number, error: unknown) => void,
  onCursorChange: (nextIndex: number) => void,
): Promise<T> {
  let lastError: unknown;

  for (let offset = 0; offset < keys.length; offset += 1) {
    const keyIndex = (startIndex + offset) % keys.length;
    try {
      const result = await operation(keys[keyIndex]);
      onCursorChange((keyIndex + 1) % keys.length);
      return result;
    } catch (error) {
      if (!shouldRotate(error)) {
        throw error;
      }

      lastError = error;
      if (offset < keys.length - 1) {
        onRetry(offset + 2, error);
      }
    }
  }

  onCursorChange((startIndex + 1) % keys.length);
  throw lastError;
}
