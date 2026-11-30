export type CircuitExample = {
  id: string;
  title: string;
  componentTypes: string[];
  spec: Record<string, unknown>;
};

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "by",
  "for",
  "from",
  "how",
  "in",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
]);

function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function scoreExample(
  example: CircuitExample,
  queryTokens: string[],
  requestedTypes: string[],
): number {
  const titleTokens = new Set(tokens(example.title));
  const idTokens = new Set(tokens(example.id));
  const componentTypes = new Set(example.componentTypes.map((type) => type.toLowerCase()));
  let score = 0;

  for (const token of queryTokens) {
    if (componentTypes.has(token)) {
      score += 6;
    } else if (titleTokens.has(token)) {
      score += 4;
    } else if (idTokens.has(token)) {
      score += 2;
    }
  }

  for (const type of requestedTypes) {
    if (componentTypes.has(type.toLowerCase())) {
      score += 8;
    }
  }

  return score;
}

export function searchCircuitExamples(
  examples: CircuitExample[],
  query: string,
  requestedTypes: string[] = [],
  limit = 2,
): CircuitExample[] {
  const queryTokens = tokens(query);
  const normalizedTypes = requestedTypes.map((type) => type.toLowerCase());

  if (queryTokens.length === 0 && normalizedTypes.length === 0) {
    return [];
  }

  const minimumRequestedTypeMatches =
    normalizedTypes.length === 0
      ? 0
      : normalizedTypes.length === 1
        ? 1
        : normalizedTypes.length <= 3
          ? 2
          : 3;

  return examples
    .map((example) => ({
      example,
      score: scoreExample(example, queryTokens, normalizedTypes),
      typeMatches: normalizedTypes.filter((type) =>
        example.componentTypes.some((component) => component.toLowerCase() === type),
      ).length,
    }))
    .filter((entry) =>
      entry.score > 0 &&
      (minimumRequestedTypeMatches === 0 ||
        entry.typeMatches >= minimumRequestedTypeMatches),
    )
    .sort(
      (left, right) =>
        right.score - left.score ||
        right.typeMatches - left.typeMatches ||
        left.example.id.localeCompare(right.example.id),
    )
    .slice(0, Math.max(1, Math.min(2, limit)))
    .map((entry) => entry.example);
}
