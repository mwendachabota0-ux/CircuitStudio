type BuilderMode = "chat" | "build";
type BuilderHistoryItem = { role: "user" | "assistant"; content: string };
type BuilderResponse = {
  nextMode?: BuilderMode;
  answer: string;
  proposal?: unknown;
  suggestedActions?: Array<{ label: string; prompt: string; replyTo?: string }>;
  buildApprovalRequested?: boolean;
};

const buildModeInstruction =
  /\b(?:click|switch(?:\s+to)?|select|choose)\s+(?:the\s+)?build(?:\s+mode)?(?:\s+tab)?\b/i;
const buildApprovalSummary =
  /^\s*(?:I can|I could|We can)\s+(?:create|make|draw|draft|generate|build)\b.*\bschematic\b/i;

function isBuildPermissionQuestion(text: string): boolean {
  return /(?:this|the) request is on standby/i.test(text) ||
    buildModeInstruction.test(text) ||
    buildApprovalSummary.test(text);
}

function getConciseBuildApprovalAnswer(text: string, proposal?: unknown): string {
  const instruction = buildModeInstruction.exec(text);
  let concise = (instruction ? text.slice(0, instruction.index) : text)
    .replace(/^(?:this|the) request is on standby[.!?]?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const nextSentence = concise.search(/[.!?](?=\s+[A-Z])/);
  if (nextSentence >= 0) concise = concise.slice(0, nextSentence + 1).trim();

  if (/^(?:I can|I could|We can)\b/i.test(concise)) return concise;
  if (
    proposal &&
    typeof proposal === "object" &&
    "summary" in proposal &&
    typeof (proposal as { summary?: unknown }).summary === "string"
  ) {
    const summary = (proposal as { summary: string }).summary.trim();
    if (summary) return `I can create a schematic for ${summary.replace(/[.!?]+$/, "")}.`;
  }
  return concise || "I can create a schematic for the circuit you described.";
}

function isBuildPermissionDecline(text: string): boolean {
  const normalized = text.trim().toLowerCase().replace(/[’]/g, "'");
  return /^(?:no|nope|not yet|not now|wait|hold on|later)\b/.test(normalized) ||
    /\b(?:don't|do not)\s+(?:build|create|draft|make)\b/.test(normalized) ||
    /\bkeep (?:it )?(?:in )?chat\b|\bkeep discussing\b/.test(normalized);
}

export function enforceBuildPermission<T extends BuilderResponse>(
  response: T,
  requestedMode: BuilderMode,
  history: BuilderHistoryItem[],
  latestUserMessage: string,
): T & BuilderResponse {
  if (requestedMode === "build") return response;

  const result = {
    ...response,
    nextMode: "chat",
  } as T & BuilderResponse;
  const previousMessage = history.at(-1);
  const approvalWasPending =
    previousMessage?.role === "assistant" &&
    isBuildPermissionQuestion(previousMessage.content);

  if (approvalWasPending && isBuildPermissionDecline(latestUserMessage)) {
    delete result.proposal;
    delete result.suggestedActions;
    delete result.buildApprovalRequested;
    result.answer = "Understood.";
    return result;
  }

  if (response.proposal) {
    delete result.proposal;
    result.answer = getConciseBuildApprovalAnswer(response.answer, response.proposal);
    result.suggestedActions = [];
    result.buildApprovalRequested = true;
    return result;
  }

  if (response.nextMode === "build") {
    delete result.proposal;
    if (isBuildPermissionQuestion(response.answer)) {
      result.answer = getConciseBuildApprovalAnswer(response.answer);
      result.suggestedActions = [];
      result.buildApprovalRequested = true;
    } else {
      delete result.buildApprovalRequested;
    }
    return result;
  }

  if (isBuildPermissionQuestion(response.answer)) {
    delete result.proposal;
    result.answer = getConciseBuildApprovalAnswer(response.answer);
    result.suggestedActions = [];
    result.buildApprovalRequested = true;
  }

  delete result.proposal;
  return result;
}
