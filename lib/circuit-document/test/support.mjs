import { readFileSync } from "node:fs";
import CircuitDraw from "@workspace/circuit-draw";

export { CircuitDraw };

export const legacyCircuitTools = {
  netlistWithMembership(spec, allowStructuralErrors) {
    return CircuitDraw.netlistWithMembership(spec, allowStructuralErrors);
  },
  validate(spec) {
    const report = CircuitDraw.validate(spec);
    return {
      errors: Array.from(report.errors ?? []),
      warnings: Array.from(report.warnings ?? []),
      topologyErrors: Array.from(report.topologyErrors ?? []),
    };
  },
};

export function readLegacyFixture(filename) {
  return JSON.parse(readFileSync(
    new URL(`../../../artifacts/circuit-studio/src/lib/fixtures/${filename}`, import.meta.url),
    "utf8",
  ));
}
