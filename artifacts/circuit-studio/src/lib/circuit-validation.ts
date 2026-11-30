export type CircuitDrawValidationReport = {
  errors: string[];
  warnings: string[];
  topologyErrors?: string[];
  topologyWarnings?: string[];
};

export type CircuitDrawValidationEngine<TSpec> = {
  validate(
    spec: TSpec,
    options: { requireConnectedWireEnds: true },
  ): CircuitDrawValidationReport;
};

export function validateWithCircuitDraw<TSpec>(
  engine: CircuitDrawValidationEngine<TSpec> | null | undefined,
  spec: TSpec,
): CircuitDrawValidationReport {
  if (!engine) {
    return {
      errors: ['CircuitDraw is not ready, so validation could not run.'],
      warnings: [],
    };
  }

  return engine.validate(spec, { requireConnectedWireEnds: true });
}

export function isCircuitDrawValid(report: CircuitDrawValidationReport): boolean {
  return report.errors.length === 0;
}
