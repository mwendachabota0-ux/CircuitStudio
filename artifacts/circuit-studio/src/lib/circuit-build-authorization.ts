function normalize(text: string): string {
  return text.toLowerCase().replace(/[’]/g, "'").trim();
}

const buildModeInstruction =
  /\b(?:click|switch(?:\s+to)?|select|choose)\s+(?:the\s+)?build(?:\s+mode)?(?:\s+tab)?\b/i;

export function getConciseBuildApprovalAnswer(text: string): string {
  const instruction = buildModeInstruction.exec(text);
  let concise = (instruction ? text.slice(0, instruction.index) : text)
    .replace(/^(?:this|the) request is on standby[.!?]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const nextSentence = concise.search(/[.!?](?=\s+[A-Z])/);
  if (nextSentence >= 0) concise = concise.slice(0, nextSentence + 1).trim();
  return concise || 'I can create a schematic for the circuit you described.';
}

export function isBuildApprovalDeclined(text: string): boolean {
  const message = normalize(text);
  return /^(?:no|nope|not yet|not now|wait|hold on|later)\b/.test(message) ||
    /\b(?:not yet|not now|wait|hold off)\b/.test(message) ||
    /\b(?:don't|do not)\s+(?:build|create|draft|make)\b/.test(message) ||
    /\bkeep (?:it )?(?:in )?chat\b|\bkeep discussing\b/.test(message);
}

export function enforceBuilderResponseMode<
  T extends { nextMode?: 'chat' | 'build'; proposal?: unknown },
>(
  response: T,
  requestedMode: 'chat' | 'build',
): T {
  if (requestedMode === 'build') return response;
  const guardedResponse = { ...response, nextMode: 'chat' as const } as T;
  delete (guardedResponse as { proposal?: unknown }).proposal;
  return guardedResponse;
}
