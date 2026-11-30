type CircuitToolResult = {
  name: string;
  arguments: unknown;
};

type JsonObject = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function extractExpectedTopology(
  toolResults: readonly CircuitToolResult[],
): JsonObject | undefined {
  for (let index = toolResults.length - 1; index >= 0; index -= 1) {
    const toolResult = toolResults[index];
    if (
      toolResult.name === "validate_circuit_spec" &&
      isJsonObject(toolResult.arguments) &&
      isJsonObject(toolResult.arguments.expectedTopology)
    ) {
      return toolResult.arguments.expectedTopology;
    }
  }

  for (let index = toolResults.length - 1; index >= 0; index -= 1) {
    const toolResult = toolResults[index];
    if (
      toolResult.name === "materialize_circuit_topology" &&
      isJsonObject(toolResult.arguments) &&
      isJsonObject(toolResult.arguments.topology)
    ) {
      return toolResult.arguments.topology;
    }
  }

  return undefined;
}
