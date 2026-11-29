type JsonObject = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getCircuitSpecShapeError(
  value: unknown,
): string | undefined {
  if (!isJsonObject(value) || !Array.isArray(value.elements)) {
    return 'The spec must be an object with an "elements" array. Pass it as { spec: { elements: [...] } }.';
  }
  if (value.elements.length === 0) {
    return 'The spec "elements" array must contain at least one element.';
  }
  return undefined;
}
