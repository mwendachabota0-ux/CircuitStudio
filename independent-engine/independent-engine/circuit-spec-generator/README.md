# CircuitSpec Generator

This independent module turns electrical parameters into CircuitSpec JSON code.
It currently includes fixed-voltage-divider, capacitor/LED, RL parallel,
three-branch parallel resistor, two-loop KVL, half-wave AC-to-DC, multistage
DC distribution, combined series-parallel resistor, and diode/LED generator
forward/reverse PN-junction, and simple FM receiver templates and does not
import or depend on CircuitDraw.

```ts
import { generateFixedVoltageDividerCode } from "@workspace/circuit-spec-generator";

const code = generateFixedVoltageDividerCode({
  supplyVoltage: 9,
  upperResistanceOhms: 1000,
  lowerResistanceOhms: 2000,
  switchClosed: true,
});
```

Generate a switched RL parallel network:

```ts
import { generateRlParallelNetworkCode } from "@workspace/circuit-spec-generator";

const code = generateRlParallelNetworkCode({
  supplyVoltage: 12,
  seriesResistanceOhms: 220,
  parallelResistanceOhms: 330,
  inductanceMillihenries: 100,
  switchClosed: true,
});
```

Generate a three-branch resistor network:

```ts
import { generateThreeBranchParallelResistorCode } from "@workspace/circuit-spec-generator";

const code = generateThreeBranchParallelResistorCode({
  supplyVoltage: 12,
  resistance1Ohms: 220,
  resistance2Ohms: 330,
  resistance3Ohms: 470,
  switchClosed: true,
});
```

Generate a two-loop KVL resistor network:

```ts
import { generateTwoLoopKvlResistorCode } from "@workspace/circuit-spec-generator";

const code = generateTwoLoopKvlResistorCode({
  supplyVoltage: 12,
  resistance1Ohms: 100,
  resistance2Ohms: 220,
  resistance3Ohms: 330,
  switchClosed: true,
});
```

Generate a filtered half-wave AC-to-DC converter:

```ts
import { generateHalfWaveAcToDcCode } from "@workspace/circuit-spec-generator";

const code = generateHalfWaveAcToDcCode({
  inputVoltageRms: 12,
  capacitanceMicrofarads: 1000,
  loadResistanceOhms: 1000,
});
```

Generate a multistage series-parallel DC distribution network:

```ts
import { generateMultistageDcDistributionCode } from "@workspace/circuit-spec-generator";

const code = generateMultistageDcDistributionCode({
  supplyVoltage: 24,
  resistance1Ohms: 100,
  resistance2Ohms: 220,
  resistance3Ohms: 330,
  resistance4Ohms: 470,
  resistance5Ohms: 1000,
  switch1Closed: true,
  switch2Closed: true,
});
```

Generate a combined series-parallel resistor network:

```ts
import { generateCombinedSeriesParallelResistorCode } from "@workspace/circuit-spec-generator";

const code = generateCombinedSeriesParallelResistorCode({
  supplyVoltage: 12,
  resistance1Ohms: 100,
  resistance2Ohms: 220,
  resistance3Ohms: 330,
  resistance4Ohms: 470,
  resistance5Ohms: 1000,
  switchClosed: true,
});
```

Generate a silicon-diode and LED series circuit:

```ts
import { generateBasicDiodeLedSeriesCode } from "@workspace/circuit-spec-generator";

const code = generateBasicDiodeLedSeriesCode({
  supplyVoltage: 9,
  resistanceOhms: 1000,
  switchClosed: true,
});
```

Generate a forward/reverse PN-junction diode network:

```ts
import { generateForwardReversePnJunctionCode } from "@workspace/circuit-spec-generator";

const code = generateForwardReversePnJunctionCode({
  supplyVoltage: 12,
  forwardSeriesResistanceOhms: 1000,
  forwardLedResistanceOhms: 470,
  reverseSeriesResistanceOhms: 1000,
  reverseLedResistanceOhms: 470,
  switchClosed: true,
});
```

Generate a simple transistor FM slope-detector front end:

```ts
import { generateSimpleFmReceiverCode } from "@workspace/circuit-spec-generator";

const code = generateSimpleFmReceiverCode({
  supplyVoltage: 9,
  baseUpperResistanceOhms: 100000,
  baseLowerResistanceOhms: 22000,
  collectorResistanceOhms: 4700,
  emitterResistanceOhms: 1000,
  antennaCouplingPicofarads: 5,
  tankInductanceNanohenries: 100,
  tankCapacitancePicofarads: 27,
  audioCouplingMicrofarads: 10,
});
```

Run its tests with:

```sh
pnpm --filter @workspace/circuit-spec-generator test
```
