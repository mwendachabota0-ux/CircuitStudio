export type CircuitSpec = Record<string, unknown> & {
  elements: unknown[];
};

export function parseCircuitSpecBlock(
  source: string,
  language: string,
): CircuitSpec | null {
  const normalizedLanguage = language.trim().toLowerCase();
  if (normalizedLanguage && normalizedLanguage !== "json") {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(source);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      !Array.isArray((parsed as Record<string, unknown>).elements)
    ) {
      return null;
    }
    return parsed as CircuitSpec;
  } catch {
    return null;
  }
}

export function findCircuitSpecInReply(reply: string): CircuitSpec | null {
  const codeFence = /```([^\r\n`]*)\r?\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;

  while ((match = codeFence.exec(reply)) !== null) {
    const spec = parseCircuitSpecBlock(match[2], match[1]);
    if (spec) {
      return spec;
    }
  }

  return null;
}
