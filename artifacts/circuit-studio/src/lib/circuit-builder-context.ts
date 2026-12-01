export const MAX_BUILDER_CONVERSATION_SUMMARY_LENGTH = 2_200;
export const RECENT_BUILDER_CONTEXT_MESSAGE_COUNT = 8;

export type BuilderContextMessage = {
  role: 'user' | 'assistant';
  content: string;
};

const CIRCUIT_CONTEXT_REFERENCE =
  /\b(circuit|schematic|circuitspec|circuitdraw|netlist|wiring|resistor|potentiometer|capacitor|diode|transistor|battery|voltage|ground|component pin|parallel branch|series circuit)\b/i;
const EXPLICIT_TOPIC_CHANGE =
  /\b(new topic|different topic|unrelated|something else|change (?:the )?subject|switch topics?|forget (?:the )?(?:circuit|design))\b/i;
const FOLLOW_UP_REFERENCE =
  /\b(it|that|this|same|those|them|yes|no|change|fix|add|remove|make)\b/i;
const GREETING =
  /^(?:(?:hi|hello|hey)(?:\s+there)?|good morning|good afternoon|good evening|thanks|thank you|okay|ok)[!.?,\s]*$/i;

export function normalizeBuilderConversationSummary(value: unknown): string {
  return typeof value === 'string'
    ? value.trim().slice(0, MAX_BUILDER_CONVERSATION_SUMMARY_LENGTH)
    : '';
}

export function shouldDropBuilderConversationSummary(
  latestUserMessage: string,
): boolean {
  const latest = latestUserMessage.trim();
  if (!latest || GREETING.test(latest)) return false;
  if (EXPLICIT_TOPIC_CHANGE.test(latest)) return true;

  const looksLikeFollowUp =
    latest.length <= 180 && FOLLOW_UP_REFERENCE.test(latest);
  return !CIRCUIT_CONTEXT_REFERENCE.test(latest) && !looksLikeFollowUp;
}

export function buildInitialBuilderConversationSummary(
  history: BuilderContextMessage[],
): string {
  const latestTopicChangeIndex = history.reduce(
    (lastChangeIndex, entry, index) =>
      entry.role === 'user' && shouldDropBuilderConversationSummary(entry.content)
        ? index
        : lastChangeIndex,
    -1,
  );
  const activeHistory = latestTopicChangeIndex >= 0
    ? history.slice(latestTopicChangeIndex)
    : history;
  const earlierEntries = activeHistory.slice(
    0,
    Math.max(0, activeHistory.length - RECENT_BUILDER_CONTEXT_MESSAGE_COUNT),
  );
  const selectedEntries = earlierEntries.length > 7
    ? [earlierEntries[0], ...earlierEntries.slice(-6)]
    : earlierEntries;
  const lines = selectedEntries.map((entry) => {
    const compact = entry.content
      .replace(/```[\s\S]*?```/g, '[older code omitted]')
      .replace(/\s+/g, ' ')
      .trim();
    const excerpt = compact.length > 200
      ? `${compact.slice(0, 140)} … ${compact.slice(-40)}`
      : compact;
    return `${entry.role === 'user' ? 'User' : 'Assistant'}: ${excerpt}`;
  });

  return lines.join('\n').slice(-MAX_BUILDER_CONVERSATION_SUMMARY_LENGTH);
}
