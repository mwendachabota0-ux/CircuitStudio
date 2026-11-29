export function getUnsupportedCircuitElementError(
  type: string,
  elementName: string,
  supportedTypes: readonly string[],
): string | undefined {
  if (supportedTypes.includes(type)) {
    return undefined;
  }

  const normalizedType = type.trim().toLowerCase();
  const caseInsensitiveMatch = supportedTypes.find(
    (supportedType) => supportedType.toLowerCase() === normalizedType,
  );
  const aliases: Record<string, string> = {
    dc_voltage_source: "dcsource",
  };
  const suggestedType =
    caseInsensitiveMatch ??
    (supportedTypes.includes(aliases[normalizedType])
      ? aliases[normalizedType]
      : undefined);
  if (suggestedType) {
    const pinGuidance =
      suggestedType === "dcsource"
        ? ' Its pins are "+" and "-".'
        : "";
    return `Type "${type}" is not an exact CircuitDraw type for "${elementName}". Use "${suggestedType}".${pinGuidance}`;
  }

  const guidance =
    normalizedType === "node"
      ? "CircuitDraw has no node symbol or pin model. If this is a junction, represent it as a named net in topology.nets and do not add a node element; if it is a requested physical part, report it as unsupported."
      : "Use get_circuit_component_reference to confirm supported parts; do not invent a symbol or pins.";
  return `Unsupported CircuitDraw type "${type}" for "${elementName}". ${guidance} Supported element types: ${supportedTypes.join(", ")}.`;
}
