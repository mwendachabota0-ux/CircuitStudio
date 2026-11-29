declare module "@workspace/circuit-draw" {
  export type CircuitDrawReport = {
    errors: string[];
    warnings: string[];
    topologyErrors?: string[];
    topologyWarnings?: string[];
  };

  export type MaterializedCircuitTopology<T extends object> = {
    spec: T;
    errors: string[];
    warnings: string[];
  };

  export type CircuitDrawApi = {
    types: string[];
    validate<T extends object>(
      spec: T,
      options?: { requireConnectedWireEnds?: boolean },
    ): CircuitDrawReport;
    materializeTopology<T extends object>(
      spec: T,
      topology: object,
    ): MaterializedCircuitTopology<T>;
    render<T extends object>(
      spec: T,
      options?: { allowStructuralErrors?: boolean },
    ): string;
    layoutWarnings<T extends object>(spec: T): string[];
  };

  const CircuitDraw: CircuitDrawApi;
  export default CircuitDraw;
}

declare module "@workspace/circuit-geometry" {
  export type CircuitComponentReferenceEntry = {
    type: string;
    requiredProperties: string[];
    optionalProperties: string[];
    pinCount: number | null;
    pinNames: string;
    pinPositions: string;
    connectionRules: string;
    validation: string;
  };

  export const CIRCUIT_COMPONENT_REFERENCE: CircuitComponentReferenceEntry[];
}
