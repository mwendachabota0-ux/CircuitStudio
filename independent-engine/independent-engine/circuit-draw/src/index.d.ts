export type CircuitDrawRenderOptions = {
  allowStructuralErrors?: boolean;
  padding?: number;
  stroke?: string;
  text?: string;
  muted?: string;
  background?: string | null;
  font?: string;
  lineWidth?: number;
  dotRadius?: number;
};

export type CircuitDrawReport = {
  errors: string[];
  warnings: string[];
  topologyErrors?: string[];
  topologyWarnings?: string[];
};

export type CircuitDrawNetlist = {
  parts: Array<{ designator: string; type: string; value: string }>;
  nets: Array<{ name: string; pins: string[] }>;
};

export interface CircuitDrawApi {
  render<T extends object>(spec: T, options?: CircuitDrawRenderOptions): string;
  validate<T extends object>(
    spec: T,
    options?: { requireConnectedWireEnds?: boolean },
  ): CircuitDrawReport;
  validateTopology<T extends object>(spec: T, topology: object): CircuitDrawReport;
  layoutWarnings<T extends object>(spec: T): string[];
  autoFix<T extends object>(spec: T): { spec: T; changes: string[] };
  materializeTopology<T extends object>(
    spec: T,
    topology: object,
  ): { spec: T; errors: string[]; warnings: string[] };
  netlist<T extends object>(spec: T, allowStructuralErrors?: boolean): CircuitDrawNetlist;
  netlistWithMembership<T extends object>(
    spec: T,
    allowStructuralErrors?: boolean,
  ): CircuitDrawNetlist & { pinMembership: object[]; routeMembership: object[] };
  buildSheet<T extends object>(spec: T): string;
  types: string[];
  defaults: {
    stroke: string;
    text: string;
    muted: string;
    background: string | null;
    font: string;
    lineWidth: number;
    dotRadius: number;
    padding: number;
  };
}

declare const CircuitDraw: CircuitDrawApi;

export { CircuitDraw };
export default CircuitDraw;
