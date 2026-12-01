export type CircuitPoint = [number, number];

export type CircuitElement = {
  type: string;
  id?: string;
  label?: string;
  value?: string;
  from?: CircuitPoint;
  to?: CircuitPoint;
  at?: CircuitPoint;
  points?: CircuitPoint[];
  closed?: boolean;
  x?: number;
  y?: number;
};

export type CircuitSpec = {
  title: string;
  elements: CircuitElement[];
};

export type FixedVoltageDividerParameters = {
  supplyVoltage: number;
  upperResistanceOhms: number;
  lowerResistanceOhms: number;
  switchClosed?: boolean;
  title?: string;
};

export type CapacitorLedParameters = {
  supplyVoltage: number;
  capacitanceMicrofarads: number;
  chargeResistanceOhms: number;
  dischargeResistanceOhms: number;
  switchClosed?: boolean;
  title?: string;
};

export type RlParallelNetworkParameters = {
  supplyVoltage: number;
  seriesResistanceOhms: number;
  parallelResistanceOhms: number;
  inductanceMillihenries: number;
  switchClosed?: boolean;
  title?: string;
};

export type ThreeBranchParallelResistorParameters = {
  supplyVoltage: number;
  resistance1Ohms: number;
  resistance2Ohms: number;
  resistance3Ohms: number;
  switchClosed?: boolean;
  title?: string;
};

export type TwoLoopKvlResistorParameters = {
  supplyVoltage: number;
  resistance1Ohms: number;
  resistance2Ohms: number;
  resistance3Ohms: number;
  switchClosed?: boolean;
  title?: string;
};

export type HalfWaveAcToDcParameters = {
  inputVoltageRms: number;
  capacitanceMicrofarads: number;
  loadResistanceOhms: number;
  title?: string;
};

export type MultistageDcDistributionParameters = {
  supplyVoltage: number;
  resistance1Ohms: number;
  resistance2Ohms: number;
  resistance3Ohms: number;
  resistance4Ohms: number;
  resistance5Ohms: number;
  switch1Closed?: boolean;
  switch2Closed?: boolean;
  title?: string;
};

export type CombinedSeriesParallelResistorParameters = {
  supplyVoltage: number;
  resistance1Ohms: number;
  resistance2Ohms: number;
  resistance3Ohms: number;
  resistance4Ohms: number;
  resistance5Ohms: number;
  switchClosed?: boolean;
  title?: string;
};

export type BasicDiodeLedSeriesParameters = {
  supplyVoltage: number;
  resistanceOhms: number;
  switchClosed?: boolean;
  title?: string;
};

export type ForwardReversePnJunctionParameters = {
  supplyVoltage: number;
  forwardSeriesResistanceOhms: number;
  forwardLedResistanceOhms: number;
  reverseSeriesResistanceOhms: number;
  reverseLedResistanceOhms: number;
  switchClosed?: boolean;
  title?: string;
};

export type SimpleFmReceiverParameters = {
  supplyVoltage: number;
  baseUpperResistanceOhms: number;
  baseLowerResistanceOhms: number;
  collectorResistanceOhms: number;
  emitterResistanceOhms: number;
  antennaCouplingPicofarads: number;
  tankInductanceNanohenries: number;
  tankCapacitancePicofarads: number;
  audioCouplingMicrofarads: number;
  switchClosed?: boolean;
  title?: string;
};

const DIVIDER_LAYOUT = {
  battery: { positive: [80, 80], negative: [80, 160] },
  switch: { from: [150, 80], to: [200, 80] },
  upperResistor: { from: [260, 80], to: [320, 80] },
  junction: [380, 80],
  lowerResistor: { from: [380, 160], to: [380, 260] },
  positiveOutput: [540, 80],
  negativeOutput: [540, 500],
} as const;

const CAPACITOR_LED_LAYOUT = {
  battery: { positive: [80, 80], negative: [80, 160] },
  switch: { from: [150, 80], to: [200, 80] },
  capacitor: { positive: [260, 260], negative: [260, 340] },
  chargeResistor: { from: [260, 150], to: [260, 210] },
  dischargeResistor: { from: [460, 150], to: [460, 250] },
  led: { anode: [460, 300], cathode: [460, 340] },
} as const;

const RL_PARALLEL_LAYOUT = {
  source: { positive: [80, 100], negative: [80, 180] },
  switch: { from: [150, 80], to: [200, 80] },
  seriesResistor: { from: [270, 80], to: [370, 80] },
  branch: [430, 80],
  parallelResistor: { from: [430, 140], to: [430, 240] },
  inductor: { from: [590, 140], to: [590, 240] },
  returnBus: { left: [430, 320], right: [590, 320] },
} as const;

const THREE_BRANCH_PARALLEL_LAYOUT = {
  source: { positive: [80, 100], negative: [80, 180] },
  switch: { from: [150, 80], to: [200, 80] },
  branchX: [320, 460, 600],
  resistorY: { from: 140, to: 240 },
  returnY: 320,
} as const;

const TWO_LOOP_KVL_LAYOUT = {
  source: { positive: [80, 100], negative: [80, 180] },
  switch: { from: [150, 80], to: [200, 80] },
  seriesResistor: { from: [270, 80], to: [370, 80] },
  branchX: [430, 590],
  branchY: { from: 140, to: 240 },
  returnY: 320,
} as const;

const HALF_WAVE_AC_TO_DC_LAYOUT = {
  source: { first: [100, 170], second: [100, 250] },
  diode: { anode: [180, 170], cathode: [260, 170] },
  capacitor: { positive: [360, 250], negative: [360, 330] },
  load: { from: [520, 250], to: [520, 350] },
  outputPositive: [640, 170],
  returnY: 420,
} as const;

const MULTISTAGE_DC_DISTRIBUTION_LAYOUT = {
  source: { positive: [80, 100], negative: [80, 180] },
  switch1: { from: [150, 80], to: [200, 80] },
  seriesResistor: { from: [270, 80], to: [370, 80] },
  branchX: [430, 650],
  upperResistorY: { from: 140, to: 220 },
  lowerResistorY: { from: 280, to: 360 },
  returnY: 440,
  switch2: { from: [650, 480], to: [650, 530] },
} as const;

const COMBINED_SERIES_PARALLEL_LAYOUT = {
  source: { positive: [80, 100], negative: [80, 180] },
  switch: { from: [150, 80], to: [200, 80] },
  seriesResistor: { from: [270, 80], to: [370, 80] },
  seriesBranchX: 430,
  seriesBranchResistorY: {
    first: { from: 140, to: 220 },
    second: { from: 280, to: 360 },
  },
  secondaryJunction: [600, 80],
  parallelResistors: [
    { x: 650, fromY: 180, toY: 280 },
    { x: 800, fromY: 180, toY: 280 },
  ],
  returnY: 440,
} as const;

const BASIC_DIODE_LED_SERIES_LAYOUT = {
  source: { positive: [80, 100], negative: [80, 180] },
  switch: { from: [150, 80], to: [200, 80] },
  resistor: { from: [270, 80], to: [370, 80] },
  diode: { anode: [450, 80], cathode: [510, 80] },
  led: { anode: [590, 80], cathode: [650, 80] },
  returnY: 260,
} as const;

const FORWARD_REVERSE_PN_JUNCTION_LAYOUT = {
  source: { positive: [80, 100], negative: [80, 180] },
  switch: { from: [150, 80], to: [200, 80] },
  branchX: [360, 650],
  upperResistorY: { from: 140, to: 220 },
  diode: {
    forward: { anode: [360, 260], cathode: [360, 320] },
    reverse: { anode: [650, 320], cathode: [650, 260] },
  },
  lowerResistorY: { from: 360, to: 440 },
  led: {
    forward: { anode: [360, 480], cathode: [360, 540] },
    reverseBranch: { anode: [650, 480], cathode: [650, 540] },
  },
  returnY: 620,
} as const;

const SIMPLE_FM_RECEIVER_LAYOUT = {
  source: { positive: [80, 80], negative: [80, 160] },
  switch: { from: [130, 80], to: [180, 80] },
  antenna: [80, 240],
  antennaCoupling: { from: [130, 240], to: [210, 240] },
  rfBus: { fromX: 140, tuningCapX: 200, antennaJoinX: 240, biasX: 300, baseX: 375, y: 260 },
  tank: {
    inductor: { from: [140, 320], to: [140, 400] },
    capacitor: { from: [200, 320], to: [200, 400] },
  },
  bias: {
    upper: { from: [300, 120], to: [300, 180] },
    lower: { from: [300, 320], to: [300, 380] },
  },
  transistor: { at: [400, 260], collector: [425, 216], emitter: [425, 304] },
  collectorResistor: { from: [425, 120], to: [425, 180] },
  emitterResistor: { from: [425, 340], to: [425, 400] },
  audioCoupling: { from: [500, 216], to: [580, 216] },
  audioOutput: [640, 216],
  returnY: 440,
} as const;

function assertPositiveFinite(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number.`);
  }
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(6)));
}

function formatResistance(ohms: number): string {
  if (ohms >= 1000) {
    return `${formatNumber(ohms / 1000)} kΩ`;
  }
  return `${formatNumber(ohms)} Ω`;
}

function validateParameters(parameters: FixedVoltageDividerParameters): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Fixed voltage-divider parameters are required.");
  }
  validateSharedParameters(parameters);
  assertPositiveFinite("upperResistanceOhms", parameters.upperResistanceOhms);
  assertPositiveFinite("lowerResistanceOhms", parameters.lowerResistanceOhms);
}

function validateSharedParameters(parameters: {
  supplyVoltage: number;
  switchClosed?: boolean;
  title?: string;
}): void {
  assertPositiveFinite("supplyVoltage", parameters.supplyVoltage);
  if (parameters.switchClosed !== undefined && typeof parameters.switchClosed !== "boolean") {
    throw new TypeError("switchClosed must be a boolean when provided.");
  }
  if (parameters.title !== undefined && (typeof parameters.title !== "string" || !parameters.title.trim())) {
    throw new TypeError("title must not be empty when provided.");
  }
}

export function generateFixedVoltageDividerSpec(
  parameters: FixedVoltageDividerParameters,
): CircuitSpec {
  validateParameters(parameters);

  const { battery, upperResistor, junction, lowerResistor, positiveOutput, negativeOutput } = DIVIDER_LAYOUT;
  const switchLayout = DIVIDER_LAYOUT.switch;
  const [positiveX, positiveY] = battery.positive;
  const [negativeX, negativeY] = battery.negative;
  const [junctionX, junctionY] = junction;

  return {
    title: parameters.title ?? "Fixed Voltage Divider",
    elements: [
      {
        type: "battery",
        id: "B1",
        label: "B1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...battery.positive],
        to: [...battery.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switchLayout.from],
        to: [...switchLayout.to],
        closed: parameters.switchClosed ?? true,
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(parameters.upperResistanceOhms),
        from: [...upperResistor.from],
        to: [...upperResistor.to],
      },
      {
        type: "resistor",
        id: "R2",
        label: "R2",
        value: formatResistance(parameters.lowerResistanceOhms),
        from: [...lowerResistor.from],
        to: [...lowerResistor.to],
      },
      {
        type: "terminal",
        id: "VOUT_PLUS",
        label: "VOUT+",
        at: [...positiveOutput],
      },
      {
        type: "terminal",
        id: "VOUT_MINUS",
        label: "VOUT-",
        at: [...negativeOutput],
      },
      {
        type: "wire",
        id: "W_BATTERY_SWITCH",
        points: [[positiveX, positiveY], [...switchLayout.from]],
      },
      {
        type: "wire",
        id: "W_SWITCH_R1",
        points: [[...switchLayout.to], [...upperResistor.from]],
      },
      {
        type: "wire",
        id: "W_R1_JUNCTION",
        points: [[...upperResistor.to], [junctionX, junctionY]],
      },
      {
        type: "wire",
        id: "W_JUNCTION_R2",
        points: [[junctionX, junctionY], [...lowerResistor.from]],
      },
      {
        type: "wire",
        id: "W_JUNCTION_OUTPUT",
        points: [[junctionX, junctionY], [...positiveOutput]],
      },
      {
        type: "wire",
        id: "W_R2_RETURN",
        points: [[...lowerResistor.to], [420, 260], [420, 340], [80, 340], [negativeX, negativeY]],
      },
      {
        type: "wire",
        id: "W_NEGATIVE_OUTPUT",
        points: [[negativeX, negativeY], [40, 160], [40, 500], [...negativeOutput]],
      },
      {
        type: "junction",
        id: "J_DIVIDER",
        x: junctionX,
        y: junctionY,
      },
    ],
  };
}

function validateCapacitorLedParameters(parameters: CapacitorLedParameters): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Capacitor LED circuit parameters are required.");
  }
  validateSharedParameters(parameters);
  assertPositiveFinite("capacitanceMicrofarads", parameters.capacitanceMicrofarads);
  assertPositiveFinite("chargeResistanceOhms", parameters.chargeResistanceOhms);
  assertPositiveFinite("dischargeResistanceOhms", parameters.dischargeResistanceOhms);
}

function validateRlParallelNetworkParameters(parameters: RlParallelNetworkParameters): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("RL parallel-network parameters are required.");
  }
  validateSharedParameters(parameters);
  assertPositiveFinite("seriesResistanceOhms", parameters.seriesResistanceOhms);
  assertPositiveFinite("parallelResistanceOhms", parameters.parallelResistanceOhms);
  assertPositiveFinite("inductanceMillihenries", parameters.inductanceMillihenries);
}

function validateThreeBranchParallelResistorParameters(
  parameters: ThreeBranchParallelResistorParameters,
): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Three-branch parallel resistor parameters are required.");
  }
  validateSharedParameters(parameters);
  assertPositiveFinite("resistance1Ohms", parameters.resistance1Ohms);
  assertPositiveFinite("resistance2Ohms", parameters.resistance2Ohms);
  assertPositiveFinite("resistance3Ohms", parameters.resistance3Ohms);
}

function validateTwoLoopKvlResistorParameters(parameters: TwoLoopKvlResistorParameters): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Two-loop KVL resistor parameters are required.");
  }
  validateSharedParameters(parameters);
  assertPositiveFinite("resistance1Ohms", parameters.resistance1Ohms);
  assertPositiveFinite("resistance2Ohms", parameters.resistance2Ohms);
  assertPositiveFinite("resistance3Ohms", parameters.resistance3Ohms);
}

function validateHalfWaveAcToDcParameters(parameters: HalfWaveAcToDcParameters): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Half-wave AC-to-DC parameters are required.");
  }
  assertPositiveFinite("inputVoltageRms", parameters.inputVoltageRms);
  assertPositiveFinite("capacitanceMicrofarads", parameters.capacitanceMicrofarads);
  assertPositiveFinite("loadResistanceOhms", parameters.loadResistanceOhms);
  if (parameters.title !== undefined && (typeof parameters.title !== "string" || !parameters.title.trim())) {
    throw new TypeError("title must not be empty when provided.");
  }
}

function validateMultistageDcDistributionParameters(
  parameters: MultistageDcDistributionParameters,
): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Multistage DC distribution parameters are required.");
  }
  assertPositiveFinite("supplyVoltage", parameters.supplyVoltage);
  assertPositiveFinite("resistance1Ohms", parameters.resistance1Ohms);
  assertPositiveFinite("resistance2Ohms", parameters.resistance2Ohms);
  assertPositiveFinite("resistance3Ohms", parameters.resistance3Ohms);
  assertPositiveFinite("resistance4Ohms", parameters.resistance4Ohms);
  assertPositiveFinite("resistance5Ohms", parameters.resistance5Ohms);
  if (parameters.switch1Closed !== undefined && typeof parameters.switch1Closed !== "boolean") {
    throw new TypeError("switch1Closed must be a boolean when provided.");
  }
  if (parameters.switch2Closed !== undefined && typeof parameters.switch2Closed !== "boolean") {
    throw new TypeError("switch2Closed must be a boolean when provided.");
  }
  if (parameters.title !== undefined && (typeof parameters.title !== "string" || !parameters.title.trim())) {
    throw new TypeError("title must not be empty when provided.");
  }
}

function validateCombinedSeriesParallelResistorParameters(
  parameters: CombinedSeriesParallelResistorParameters,
): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Combined series-parallel resistor parameters are required.");
  }
  validateSharedParameters(parameters);
  assertPositiveFinite("resistance1Ohms", parameters.resistance1Ohms);
  assertPositiveFinite("resistance2Ohms", parameters.resistance2Ohms);
  assertPositiveFinite("resistance3Ohms", parameters.resistance3Ohms);
  assertPositiveFinite("resistance4Ohms", parameters.resistance4Ohms);
  assertPositiveFinite("resistance5Ohms", parameters.resistance5Ohms);
}

function validateBasicDiodeLedSeriesParameters(parameters: BasicDiodeLedSeriesParameters): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Diode and LED series-circuit parameters are required.");
  }
  validateSharedParameters(parameters);
  assertPositiveFinite("resistanceOhms", parameters.resistanceOhms);
}

function validateForwardReversePnJunctionParameters(
  parameters: ForwardReversePnJunctionParameters,
): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Forward/reverse PN-junction parameters are required.");
  }
  validateSharedParameters(parameters);
  assertPositiveFinite("forwardSeriesResistanceOhms", parameters.forwardSeriesResistanceOhms);
  assertPositiveFinite("forwardLedResistanceOhms", parameters.forwardLedResistanceOhms);
  assertPositiveFinite("reverseSeriesResistanceOhms", parameters.reverseSeriesResistanceOhms);
  assertPositiveFinite("reverseLedResistanceOhms", parameters.reverseLedResistanceOhms);
}

function validateSimpleFmReceiverParameters(parameters: SimpleFmReceiverParameters): void {
  if (!parameters || typeof parameters !== "object") {
    throw new TypeError("Simple FM receiver parameters are required.");
  }
  validateSharedParameters(parameters);
  assertPositiveFinite("baseUpperResistanceOhms", parameters.baseUpperResistanceOhms);
  assertPositiveFinite("baseLowerResistanceOhms", parameters.baseLowerResistanceOhms);
  assertPositiveFinite("collectorResistanceOhms", parameters.collectorResistanceOhms);
  assertPositiveFinite("emitterResistanceOhms", parameters.emitterResistanceOhms);
  assertPositiveFinite("antennaCouplingPicofarads", parameters.antennaCouplingPicofarads);
  assertPositiveFinite("tankInductanceNanohenries", parameters.tankInductanceNanohenries);
  assertPositiveFinite("tankCapacitancePicofarads", parameters.tankCapacitancePicofarads);
  assertPositiveFinite("audioCouplingMicrofarads", parameters.audioCouplingMicrofarads);
}

export function generateCapacitorLedSpec(parameters: CapacitorLedParameters): CircuitSpec {
  validateCapacitorLedParameters(parameters);

  const { battery, switch: switchLayout, capacitor, chargeResistor, dischargeResistor, led } =
    CAPACITOR_LED_LAYOUT;
  const [batteryPositiveX, batteryPositiveY] = battery.positive;
  const [batteryNegativeX, batteryNegativeY] = battery.negative;

  return {
    title: parameters.title ?? "Capacitor Charging and Discharging with LED",
    elements: [
      {
        type: "battery",
        id: "B1",
        label: "B1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...battery.positive],
        to: [...battery.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switchLayout.from],
        to: [...switchLayout.to],
        closed: parameters.switchClosed ?? true,
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(parameters.chargeResistanceOhms),
        from: [...chargeResistor.from],
        to: [...chargeResistor.to],
      },
      {
        type: "electrolytic",
        id: "C1",
        label: "C1",
        value: `${formatNumber(parameters.capacitanceMicrofarads)} µF`,
        from: [...capacitor.positive],
        to: [...capacitor.negative],
      },
      {
        type: "resistor",
        id: "R2",
        label: "R2",
        value: formatResistance(parameters.dischargeResistanceOhms),
        from: [...dischargeResistor.from],
        to: [...dischargeResistor.to],
      },
      {
        type: "led",
        id: "D1",
        label: "D1",
        value: "LED",
        from: [...led.anode],
        to: [...led.cathode],
      },
      {
        type: "wire",
        id: "W_BATTERY_SWITCH",
        points: [[batteryPositiveX, batteryPositiveY], [...switchLayout.from]],
      },
      {
        type: "wire",
        id: "W_SWITCH_FEED",
        points: [[...switchLayout.to], [260, 80], [460, 80]],
      },
      {
        type: "wire",
        id: "W_R1_FEED",
        points: [[260, 80], [...chargeResistor.from]],
      },
      {
        type: "wire",
        id: "W_R1_CAPACITOR",
        points: [[...chargeResistor.to], [...capacitor.positive]],
      },
      {
        type: "wire",
        id: "W_R2_FEED",
        points: [[460, 80], [...dischargeResistor.from]],
      },
      {
        type: "wire",
        id: "W_R2_LED",
        points: [[...dischargeResistor.to], [...led.anode]],
      },
      {
        type: "wire",
        id: "W_CAPACITOR_RETURN",
        points: [[...capacitor.negative], [260, 400]],
      },
      {
        type: "wire",
        id: "W_LED_RETURN",
        points: [[...led.cathode], [460, 400]],
      },
      {
        type: "wire",
        id: "W_BATTERY_RETURN",
        points: [[460, 400], [80, 400], [batteryNegativeX, batteryNegativeY]],
      },
      { type: "junction", id: "J_R1_BRANCH", x: 260, y: 80 },
      { type: "junction", id: "J_R2_BRANCH", x: 460, y: 80 },
      { type: "junction", id: "J_CAPACITOR_RETURN", x: 260, y: 400 },
      { type: "junction", id: "J_LED_RETURN", x: 460, y: 400 },
    ],
  };
}

export function generateRlParallelNetworkSpec(parameters: RlParallelNetworkParameters): CircuitSpec {
  validateRlParallelNetworkParameters(parameters);

  const { source, switch: switchLayout, seriesResistor, branch, parallelResistor, inductor, returnBus } =
    RL_PARALLEL_LAYOUT;
  const [sourcePositiveX, sourcePositiveY] = source.positive;
  const [sourceNegativeX, sourceNegativeY] = source.negative;
  const [branchX, branchY] = branch;
  const [returnLeftX, returnY] = returnBus.left;
  const [returnRightX] = returnBus.right;

  return {
    title: parameters.title ?? "RL Parallel Network",
    elements: [
      {
        type: "dcsource",
        id: "V1",
        label: "V1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...source.positive],
        to: [...source.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switchLayout.from],
        to: [...switchLayout.to],
        closed: parameters.switchClosed ?? true,
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(parameters.seriesResistanceOhms),
        from: [...seriesResistor.from],
        to: [...seriesResistor.to],
      },
      {
        type: "resistor",
        id: "R2",
        label: "R2",
        value: formatResistance(parameters.parallelResistanceOhms),
        from: [...parallelResistor.from],
        to: [...parallelResistor.to],
      },
      {
        type: "inductor",
        id: "L1",
        label: "L1",
        value: `${formatNumber(parameters.inductanceMillihenries)} mH`,
        from: [...inductor.from],
        to: [...inductor.to],
      },
      {
        type: "wire",
        id: "W_SOURCE_SWITCH",
        points: [[sourcePositiveX, sourcePositiveY], [sourcePositiveX, 80], [...switchLayout.from]],
      },
      {
        type: "wire",
        id: "W_SWITCH_R1",
        points: [[...switchLayout.to], [...seriesResistor.from]],
      },
      {
        type: "wire",
        id: "W_R1_BRANCH",
        points: [[...seriesResistor.to], [branchX, branchY]],
      },
      {
        type: "wire",
        id: "W_BRANCH_R2",
        points: [[branchX, branchY], [...parallelResistor.from]],
      },
      {
        type: "wire",
        id: "W_BRANCH_L1",
        points: [[branchX, branchY], [returnRightX, branchY], [...inductor.from]],
      },
      {
        type: "wire",
        id: "W_R2_RETURN",
        points: [[...parallelResistor.to], [returnLeftX, returnY], [sourceNegativeX, returnY], [sourceNegativeX, sourceNegativeY]],
      },
      {
        type: "wire",
        id: "W_L1_RETURN",
        points: [[...inductor.to], [returnRightX, returnY], [returnLeftX, returnY]],
      },
      { type: "junction", id: "J_PARALLEL_TOP", x: branchX, y: branchY },
      { type: "junction", id: "J_L1_TOP", x: returnRightX, y: branchY },
      { type: "junction", id: "J_PARALLEL_RETURN", x: returnLeftX, y: returnY },
      { type: "junction", id: "J_L1_RETURN", x: returnRightX, y: returnY },
    ],
  };
}

export function generateThreeBranchParallelResistorSpec(
  parameters: ThreeBranchParallelResistorParameters,
): CircuitSpec {
  validateThreeBranchParallelResistorParameters(parameters);

  const { source, switch: switchLayout, branchX, resistorY, returnY } =
    THREE_BRANCH_PARALLEL_LAYOUT;
  const [sourcePositiveX, sourcePositiveY] = source.positive;
  const [sourceNegativeX, sourceNegativeY] = source.negative;
  const [x1, x2, x3] = branchX;
  const resistorValues = [
    parameters.resistance1Ohms,
    parameters.resistance2Ohms,
    parameters.resistance3Ohms,
  ];
  const resistorXs = [x1, x2, x3];

  return {
    title: parameters.title ?? "Three-Branch Parallel Resistor Network (KCL)",
    elements: [
      {
        type: "dcsource",
        id: "V1",
        label: "V1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...source.positive],
        to: [...source.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switchLayout.from],
        to: [...switchLayout.to],
        closed: parameters.switchClosed ?? true,
      },
      ...resistorXs.map((x, index) => ({
        type: "resistor",
        id: `R${index + 1}`,
        label: `R${index + 1}`,
        value: formatResistance(resistorValues[index]),
        from: [x, resistorY.from] as CircuitPoint,
        to: [x, resistorY.to] as CircuitPoint,
      })),
      {
        type: "wire",
        id: "W_SOURCE_SWITCH",
        points: [[sourcePositiveX, sourcePositiveY], [sourcePositiveX, 80], [...switchLayout.from]],
      },
      {
        type: "wire",
        id: "W_SWITCH_TOP_RAIL",
        points: [[...switchLayout.to], [x1, 80]],
      },
      {
        type: "wire",
        id: "W_TOP_RAIL",
        points: [[x1, 80], [x2, 80], [x3, 80]],
      },
      ...resistorXs.map((x, index) => ({
        type: "wire",
        id: `W_R${index + 1}_FEED`,
        points: [[x, 80], [x, resistorY.from]] as CircuitPoint[],
      })),
      ...resistorXs.map((x, index) => ({
        type: "wire",
        id: `W_R${index + 1}_RETURN`,
        points: [[x, resistorY.to], [x, returnY]] as CircuitPoint[],
      })),
      {
        type: "wire",
        id: "W_BOTTOM_RAIL",
        points: [[x1, returnY], [x2, returnY], [x3, returnY]],
      },
      {
        type: "wire",
        id: "W_SOURCE_RETURN",
        points: [[x1, returnY], [sourceNegativeX, returnY], [sourceNegativeX, sourceNegativeY]],
      },
      ...resistorXs.map((x, index) => ({
        type: "junction",
        id: `J_TOP_R${index + 1}`,
        x,
        y: 80,
      })),
      ...resistorXs.map((x, index) => ({
        type: "junction",
        id: `J_BOTTOM_R${index + 1}`,
        x,
        y: returnY,
      })),
    ],
  };
}

export function generateTwoLoopKvlResistorSpec(parameters: TwoLoopKvlResistorParameters): CircuitSpec {
  validateTwoLoopKvlResistorParameters(parameters);

  const { source, switch: switchLayout, seriesResistor, branchX, branchY, returnY } =
    TWO_LOOP_KVL_LAYOUT;
  const [sourcePositiveX, sourcePositiveY] = source.positive;
  const [sourceNegativeX, sourceNegativeY] = source.negative;
  const [branchX1, branchX2] = branchX;

  return {
    title: parameters.title ?? "Two-Loop Resistor Network (KVL)",
    elements: [
      {
        type: "dcsource",
        id: "V1",
        label: "V1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...source.positive],
        to: [...source.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switchLayout.from],
        to: [...switchLayout.to],
        closed: parameters.switchClosed ?? true,
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(parameters.resistance1Ohms),
        from: [...seriesResistor.from],
        to: [...seriesResistor.to],
      },
      {
        type: "resistor",
        id: "R2",
        label: "R2",
        value: formatResistance(parameters.resistance2Ohms),
        from: [branchX1, branchY.from],
        to: [branchX1, branchY.to],
      },
      {
        type: "resistor",
        id: "R3",
        label: "R3",
        value: formatResistance(parameters.resistance3Ohms),
        from: [branchX2, branchY.from],
        to: [branchX2, branchY.to],
      },
      {
        type: "wire",
        id: "W_SOURCE_SWITCH",
        points: [[sourcePositiveX, sourcePositiveY], [sourcePositiveX, 80], [...switchLayout.from]],
      },
      {
        type: "wire",
        id: "W_SWITCH_R1",
        points: [[...switchLayout.to], [...seriesResistor.from]],
      },
      {
        type: "wire",
        id: "W_R1_BRANCH",
        points: [[...seriesResistor.to], [branchX1, 80]],
      },
      {
        type: "wire",
        id: "W_BRANCH_R3",
        points: [[branchX1, 80], [branchX2, 80]],
      },
      {
        type: "wire",
        id: "W_R2_FEED",
        points: [[branchX1, 80], [branchX1, branchY.from]],
      },
      {
        type: "wire",
        id: "W_R3_FEED",
        points: [[branchX2, 80], [branchX2, branchY.from]],
      },
      {
        type: "wire",
        id: "W_R2_RETURN",
        points: [[branchX1, branchY.to], [branchX1, returnY]],
      },
      {
        type: "wire",
        id: "W_R3_RETURN",
        points: [[branchX2, branchY.to], [branchX2, returnY]],
      },
      {
        type: "wire",
        id: "W_RETURN_BUS",
        points: [[branchX1, returnY], [branchX2, returnY]],
      },
      {
        type: "wire",
        id: "W_SOURCE_RETURN",
        points: [[branchX1, returnY], [sourceNegativeX, returnY], [sourceNegativeX, sourceNegativeY]],
      },
      { type: "junction", id: "J_PARALLEL_TOP", x: branchX1, y: 80 },
      { type: "junction", id: "J_R3_TOP", x: branchX2, y: 80 },
      { type: "junction", id: "J_R2_RETURN", x: branchX1, y: returnY },
      { type: "junction", id: "J_R3_RETURN", x: branchX2, y: returnY },
    ],
  };
}

export function generateHalfWaveAcToDcSpec(parameters: HalfWaveAcToDcParameters): CircuitSpec {
  validateHalfWaveAcToDcParameters(parameters);

  const { source, diode, capacitor, load, outputPositive, returnY } = HALF_WAVE_AC_TO_DC_LAYOUT;
  const [sourceFirstX, sourceFirstY] = source.first;
  const [sourceSecondX, sourceSecondY] = source.second;
  const [outputPositiveX, outputPositiveY] = outputPositive;

  return {
    title: parameters.title ?? "Half-Wave AC-to-DC Converter",
    elements: [
      {
        type: "acsource",
        id: "AC1",
        label: "AC1",
        value: `${formatNumber(parameters.inputVoltageRms)}V AC`,
        from: [...source.first],
        to: [...source.second],
      },
      {
        type: "diode",
        id: "D1",
        label: "D1",
        value: "Rectifier diode",
        from: [...diode.anode],
        to: [...diode.cathode],
      },
      {
        type: "electrolytic",
        id: "C1",
        label: "C1",
        value: `${formatNumber(parameters.capacitanceMicrofarads)} µF / 25 V`,
        from: [...capacitor.positive],
        to: [...capacitor.negative],
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(parameters.loadResistanceOhms),
        from: [...load.from],
        to: [...load.to],
      },
      {
        type: "terminal",
        id: "VOUT_PLUS",
        label: "DC+",
        at: [...outputPositive],
      },
      {
        type: "terminal",
        id: "VOUT_MINUS",
        label: "DC-",
        at: [outputPositiveX, returnY],
      },
      {
        type: "wire",
        id: "W_AC_DIODE",
        points: [[sourceFirstX, sourceFirstY], [...diode.anode]],
      },
      {
        type: "wire",
        id: "W_DIODE_OUTPUT",
        points: [[...diode.cathode], [capacitor.positive[0], outputPositiveY], [load.from[0], outputPositiveY], [outputPositiveX, outputPositiveY]],
      },
      {
        type: "wire",
        id: "W_OUTPUT_CAPACITOR",
        points: [[capacitor.positive[0], outputPositiveY], [...capacitor.positive]],
      },
      {
        type: "wire",
        id: "W_OUTPUT_LOAD",
        points: [[520, outputPositiveY], [...load.from]],
      },
      {
        type: "wire",
        id: "W_CAPACITOR_RETURN",
        points: [[...capacitor.negative], [capacitor.negative[0], returnY]],
      },
      {
        type: "wire",
        id: "W_LOAD_RETURN",
        points: [[...load.to], [load.to[0], returnY]],
      },
      {
        type: "wire",
        id: "W_AC_RETURN",
        points: [[sourceSecondX, sourceSecondY], [sourceSecondX, returnY], [capacitor.negative[0], returnY]],
      },
      {
        type: "wire",
        id: "W_OUTPUT_RETURN",
        points: [[capacitor.negative[0], returnY], [outputPositiveX, returnY]],
      },
      { type: "junction", id: "J_DC_POSITIVE", x: capacitor.positive[0], y: outputPositiveY },
      { type: "junction", id: "J_LOAD_POSITIVE", x: load.from[0], y: outputPositiveY },
      { type: "junction", id: "J_CAPACITOR_RETURN", x: capacitor.negative[0], y: returnY },
      { type: "junction", id: "J_LOAD_RETURN", x: load.to[0], y: returnY },
    ],
  };
}

export function generateMultistageDcDistributionSpec(
  parameters: MultistageDcDistributionParameters,
): CircuitSpec {
  validateMultistageDcDistributionParameters(parameters);

  const { source, switch1, seriesResistor, branchX, upperResistorY, lowerResistorY, returnY, switch2 } =
    MULTISTAGE_DC_DISTRIBUTION_LAYOUT;
  const [sourcePositiveX, sourcePositiveY] = source.positive;
  const [sourceNegativeX, sourceNegativeY] = source.negative;
  const [branchX1, branchX2] = branchX;
  const resistorValues = [
    parameters.resistance1Ohms,
    parameters.resistance2Ohms,
    parameters.resistance3Ohms,
    parameters.resistance4Ohms,
    parameters.resistance5Ohms,
  ];

  return {
    title: parameters.title ?? "Multistage DC Power Distribution Network",
    elements: [
      {
        type: "dcsource",
        id: "V1",
        label: "V1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...source.positive],
        to: [...source.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switch1.from],
        to: [...switch1.to],
        closed: parameters.switch1Closed ?? true,
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(resistorValues[0]),
        from: [...seriesResistor.from],
        to: [...seriesResistor.to],
      },
      {
        type: "resistor",
        id: "R2",
        label: "R2",
        value: formatResistance(resistorValues[1]),
        from: [branchX1, upperResistorY.from],
        to: [branchX1, upperResistorY.to],
      },
      {
        type: "resistor",
        id: "R3",
        label: "R3",
        value: formatResistance(resistorValues[2]),
        from: [branchX1, lowerResistorY.from],
        to: [branchX1, lowerResistorY.to],
      },
      {
        type: "resistor",
        id: "R4",
        label: "R4",
        value: formatResistance(resistorValues[3]),
        from: [branchX2, upperResistorY.from],
        to: [branchX2, upperResistorY.to],
      },
      {
        type: "resistor",
        id: "R5",
        label: "R5",
        value: formatResistance(resistorValues[4]),
        from: [branchX2, lowerResistorY.from],
        to: [branchX2, lowerResistorY.to],
      },
      {
        type: "switch",
        id: "S2",
        label: "S2",
        from: [...switch2.from],
        to: [...switch2.to],
        closed: parameters.switch2Closed ?? true,
      },
      {
        type: "wire",
        id: "W_SOURCE_S1",
        points: [[sourcePositiveX, sourcePositiveY], [sourcePositiveX, 80], [...switch1.from]],
      },
      {
        type: "wire",
        id: "W_S1_R1",
        points: [[...switch1.to], [...seriesResistor.from]],
      },
      {
        type: "wire",
        id: "W_R1_BRANCH",
        points: [[...seriesResistor.to], [branchX1, 80]],
      },
      {
        type: "wire",
        id: "W_BRANCH_R4",
        points: [[branchX1, 80], [branchX2, 80]],
      },
      {
        type: "wire",
        id: "W_R2_FEED",
        points: [[branchX1, 80], [branchX1, upperResistorY.from]],
      },
      {
        type: "wire",
        id: "W_R2_R3",
        points: [[branchX1, upperResistorY.to], [branchX1, lowerResistorY.from]],
      },
      {
        type: "wire",
        id: "W_R3_RETURN",
        points: [[branchX1, lowerResistorY.to], [branchX1, returnY]],
      },
      {
        type: "wire",
        id: "W_R4_FEED",
        points: [[branchX2, 80], [branchX2, upperResistorY.from]],
      },
      {
        type: "wire",
        id: "W_R4_R5",
        points: [[branchX2, upperResistorY.to], [branchX2, lowerResistorY.from]],
      },
      {
        type: "wire",
        id: "W_R5_RETURN",
        points: [[branchX2, lowerResistorY.to], [branchX2, returnY]],
      },
      {
        type: "wire",
        id: "W_BRANCH_RETURN",
        points: [[branchX1, returnY], [switch2.from[0], returnY], [switch2.from[0], switch2.from[1]]],
      },
      {
        type: "wire",
        id: "W_S2_SOURCE_RETURN",
        points: [[...switch2.to], [sourceNegativeX, 530], [sourceNegativeX, sourceNegativeY]],
      },
      { type: "junction", id: "J_PARALLEL_TOP", x: branchX1, y: 80 },
      { type: "junction", id: "J_BRANCH_R4_TOP", x: branchX2, y: 80 },
      { type: "junction", id: "J_PARALLEL_RETURN", x: branchX1, y: returnY },
      { type: "junction", id: "J_BRANCH_R5_RETURN", x: branchX2, y: returnY },
    ],
  };
}

export function generateCombinedSeriesParallelResistorSpec(
  parameters: CombinedSeriesParallelResistorParameters,
): CircuitSpec {
  validateCombinedSeriesParallelResistorParameters(parameters);

  const {
    source,
    switch: switchLayout,
    seriesResistor,
    seriesBranchX,
    seriesBranchResistorY,
    secondaryJunction,
    parallelResistors,
    returnY,
  } = COMBINED_SERIES_PARALLEL_LAYOUT;
  const [sourcePositiveX, sourcePositiveY] = source.positive;
  const [sourceNegativeX, sourceNegativeY] = source.negative;
  const [secondaryX, secondaryY] = secondaryJunction;
  const [parallelResistor4, parallelResistor5] = parallelResistors;
  const resistorValues = [
    parameters.resistance1Ohms,
    parameters.resistance2Ohms,
    parameters.resistance3Ohms,
    parameters.resistance4Ohms,
    parameters.resistance5Ohms,
  ];

  return {
    title: parameters.title ?? "Combined Series-Parallel Resistor Network",
    elements: [
      {
        type: "dcsource",
        id: "V1",
        label: "V1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...source.positive],
        to: [...source.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switchLayout.from],
        to: [...switchLayout.to],
        closed: parameters.switchClosed ?? true,
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(resistorValues[0]),
        from: [...seriesResistor.from],
        to: [...seriesResistor.to],
      },
      {
        type: "resistor",
        id: "R2",
        label: "R2",
        value: formatResistance(resistorValues[1]),
        from: [seriesBranchX, seriesBranchResistorY.first.from],
        to: [seriesBranchX, seriesBranchResistorY.first.to],
      },
      {
        type: "resistor",
        id: "R3",
        label: "R3",
        value: formatResistance(resistorValues[2]),
        from: [seriesBranchX, seriesBranchResistorY.second.from],
        to: [seriesBranchX, seriesBranchResistorY.second.to],
      },
      {
        type: "resistor",
        id: "R4",
        label: "R4",
        value: formatResistance(resistorValues[3]),
        from: [parallelResistor4.x, parallelResistor4.fromY],
        to: [parallelResistor4.x, parallelResistor4.toY],
      },
      {
        type: "resistor",
        id: "R5",
        label: "R5",
        value: formatResistance(resistorValues[4]),
        from: [parallelResistor5.x, parallelResistor5.fromY],
        to: [parallelResistor5.x, parallelResistor5.toY],
      },
      {
        type: "wire",
        id: "W_SOURCE_SWITCH",
        points: [[sourcePositiveX, sourcePositiveY], [sourcePositiveX, 80], [...switchLayout.from]],
      },
      {
        type: "wire",
        id: "W_SWITCH_R1",
        points: [[...switchLayout.to], [...seriesResistor.from]],
      },
      {
        type: "wire",
        id: "W_R1_MAIN_JUNCTION",
        points: [[...seriesResistor.to], [seriesBranchX, 80]],
      },
      {
        type: "wire",
        id: "W_MAIN_SECONDARY_BRANCH",
        points: [[seriesBranchX, 80], [secondaryX, secondaryY]],
      },
      {
        type: "wire",
        id: "W_SECONDARY_TOP_BUS",
        points: [[secondaryX, secondaryY], [parallelResistor4.x, secondaryY], [parallelResistor5.x, secondaryY]],
      },
      {
        type: "wire",
        id: "W_R2_FEED",
        points: [[seriesBranchX, 80], [seriesBranchX, seriesBranchResistorY.first.from]],
      },
      {
        type: "wire",
        id: "W_R2_R3",
        points: [[seriesBranchX, seriesBranchResistorY.first.to], [seriesBranchX, seriesBranchResistorY.second.from]],
      },
      {
        type: "wire",
        id: "W_R3_RETURN",
        points: [[seriesBranchX, seriesBranchResistorY.second.to], [seriesBranchX, returnY]],
      },
      {
        type: "wire",
        id: "W_R4_FEED",
        points: [[parallelResistor4.x, secondaryY], [parallelResistor4.x, parallelResistor4.fromY]],
      },
      {
        type: "wire",
        id: "W_R5_FEED",
        points: [[parallelResistor5.x, secondaryY], [parallelResistor5.x, parallelResistor5.fromY]],
      },
      {
        type: "wire",
        id: "W_R4_RETURN",
        points: [[parallelResistor4.x, parallelResistor4.toY], [parallelResistor4.x, returnY]],
      },
      {
        type: "wire",
        id: "W_R5_RETURN",
        points: [[parallelResistor5.x, parallelResistor5.toY], [parallelResistor5.x, returnY]],
      },
      {
        type: "wire",
        id: "W_COMMON_RETURN",
        points: [[seriesBranchX, returnY], [parallelResistor4.x, returnY], [parallelResistor5.x, returnY]],
      },
      {
        type: "wire",
        id: "W_SOURCE_RETURN",
        points: [[seriesBranchX, returnY], [sourceNegativeX, returnY], [sourceNegativeX, sourceNegativeY]],
      },
      { type: "junction", id: "J_MAIN_BRANCH", x: seriesBranchX, y: 80 },
      { type: "junction", id: "J_SECONDARY_BRANCH", x: secondaryX, y: secondaryY },
      { type: "junction", id: "J_R4_TOP", x: parallelResistor4.x, y: secondaryY },
      { type: "junction", id: "J_R5_TOP", x: parallelResistor5.x, y: secondaryY },
      { type: "junction", id: "J_SERIES_BRANCH_RETURN", x: seriesBranchX, y: returnY },
      { type: "junction", id: "J_R4_RETURN", x: parallelResistor4.x, y: returnY },
      { type: "junction", id: "J_R5_RETURN", x: parallelResistor5.x, y: returnY },
    ],
  };
}

export function generateBasicDiodeLedSeriesSpec(
  parameters: BasicDiodeLedSeriesParameters,
): CircuitSpec {
  validateBasicDiodeLedSeriesParameters(parameters);

  const { source, switch: switchLayout, resistor, diode, led, returnY } =
    BASIC_DIODE_LED_SERIES_LAYOUT;
  const [sourcePositiveX, sourcePositiveY] = source.positive;
  const [sourceNegativeX, sourceNegativeY] = source.negative;
  const [ledCathodeX, ledCathodeY] = led.cathode;

  return {
    title: parameters.title ?? "Basic Semiconductor Diode and LED Series Circuit",
    elements: [
      {
        type: "dcsource",
        id: "V1",
        label: "V1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...source.positive],
        to: [...source.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switchLayout.from],
        to: [...switchLayout.to],
        closed: parameters.switchClosed ?? true,
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(parameters.resistanceOhms),
        from: [...resistor.from],
        to: [...resistor.to],
      },
      {
        type: "diode",
        id: "D1",
        label: "D1",
        value: "1N4007",
        from: [...diode.anode],
        to: [...diode.cathode],
      },
      {
        type: "led",
        id: "D2",
        label: "D2",
        value: "Red LED",
        from: [...led.anode],
        to: [...led.cathode],
      },
      {
        type: "wire",
        id: "W_SOURCE_SWITCH",
        points: [[sourcePositiveX, sourcePositiveY], [sourcePositiveX, 80], [...switchLayout.from]],
      },
      {
        type: "wire",
        id: "W_SWITCH_R1",
        points: [[...switchLayout.to], [...resistor.from]],
      },
      {
        type: "wire",
        id: "W_R1_D1",
        points: [[...resistor.to], [...diode.anode]],
      },
      {
        type: "wire",
        id: "W_D1_D2",
        points: [[...diode.cathode], [...led.anode]],
      },
      {
        type: "wire",
        id: "W_D2_RETURN",
        points: [[ledCathodeX, ledCathodeY], [ledCathodeX, returnY], [sourceNegativeX, returnY], [sourceNegativeX, sourceNegativeY]],
      },
    ],
  };
}

export function generateForwardReversePnJunctionSpec(
  parameters: ForwardReversePnJunctionParameters,
): CircuitSpec {
  validateForwardReversePnJunctionParameters(parameters);

  const { source, switch: switchLayout, branchX, upperResistorY, diode, lowerResistorY, led, returnY } =
    FORWARD_REVERSE_PN_JUNCTION_LAYOUT;
  const [sourcePositiveX, sourcePositiveY] = source.positive;
  const [sourceNegativeX, sourceNegativeY] = source.negative;
  const [branchX1, branchX2] = branchX;

  return {
    title: parameters.title ?? "Forward and Reverse Biased PN Junction Diode Network",
    elements: [
      {
        type: "dcsource",
        id: "V1",
        label: "V1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...source.positive],
        to: [...source.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switchLayout.from],
        to: [...switchLayout.to],
        closed: parameters.switchClosed ?? true,
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(parameters.forwardSeriesResistanceOhms),
        from: [branchX1, upperResistorY.from],
        to: [branchX1, upperResistorY.to],
      },
      {
        type: "diode",
        id: "D1",
        label: "D1",
        value: "1N4007",
        from: [...diode.forward.anode],
        to: [...diode.forward.cathode],
      },
      {
        type: "resistor",
        id: "R3",
        label: "R3",
        value: formatResistance(parameters.forwardLedResistanceOhms),
        from: [branchX1, lowerResistorY.from],
        to: [branchX1, lowerResistorY.to],
      },
      {
        type: "led",
        id: "LED1",
        label: "LED1",
        value: "LED",
        from: [...led.forward.anode],
        to: [...led.forward.cathode],
      },
      {
        type: "resistor",
        id: "R2",
        label: "R2",
        value: formatResistance(parameters.reverseSeriesResistanceOhms),
        from: [branchX2, upperResistorY.from],
        to: [branchX2, upperResistorY.to],
      },
      {
        type: "diode",
        id: "D2",
        label: "D2",
        value: "1N4007",
        from: [...diode.reverse.anode],
        to: [...diode.reverse.cathode],
      },
      {
        type: "resistor",
        id: "R4",
        label: "R4",
        value: formatResistance(parameters.reverseLedResistanceOhms),
        from: [branchX2, lowerResistorY.from],
        to: [branchX2, lowerResistorY.to],
      },
      {
        type: "led",
        id: "LED2",
        label: "LED2",
        value: "LED",
        from: [...led.reverseBranch.anode],
        to: [...led.reverseBranch.cathode],
      },
      {
        type: "wire",
        id: "W_SOURCE_SWITCH",
        points: [[sourcePositiveX, sourcePositiveY], [sourcePositiveX, 80], [...switchLayout.from]],
      },
      {
        type: "wire",
        id: "W_TOP_RAIL",
        points: [[...switchLayout.to], [branchX1, 80], [branchX2, 80]],
      },
      {
        type: "wire",
        id: "W_R1_FEED",
        points: [[branchX1, 80], [branchX1, upperResistorY.from]],
      },
      {
        type: "wire",
        id: "W_R2_FEED",
        points: [[branchX2, 80], [branchX2, upperResistorY.from]],
      },
      {
        type: "wire",
        id: "W_R1_D1",
        points: [[branchX1, upperResistorY.to], [...diode.forward.anode]],
      },
      {
        type: "wire",
        id: "W_D1_R3",
        points: [[...diode.forward.cathode], [branchX1, lowerResistorY.from]],
      },
      {
        type: "wire",
        id: "W_R3_LED1",
        points: [[branchX1, lowerResistorY.to], [...led.forward.anode]],
      },
      {
        type: "wire",
        id: "W_R2_D2",
        points: [[branchX2, upperResistorY.to], [...diode.reverse.cathode]],
      },
      {
        type: "wire",
        id: "W_D2_R4",
        points: [[...diode.reverse.anode], [branchX2, lowerResistorY.from]],
      },
      {
        type: "wire",
        id: "W_R4_LED2",
        points: [[branchX2, lowerResistorY.to], [...led.reverseBranch.anode]],
      },
      {
        type: "wire",
        id: "W_BRANCH_RETURN",
        points: [[...led.forward.cathode], [branchX1, returnY], [branchX2, returnY], [branchX2, led.reverseBranch.cathode[1]]],
      },
      {
        type: "wire",
        id: "W_SOURCE_RETURN",
        points: [[branchX1, returnY], [sourceNegativeX, returnY], [sourceNegativeX, sourceNegativeY]],
      },
      { type: "junction", id: "J_FORWARD_BRANCH", x: branchX1, y: 80 },
      { type: "junction", id: "J_REVERSE_BRANCH", x: branchX2, y: 80 },
      { type: "junction", id: "J_FORWARD_RETURN", x: branchX1, y: returnY },
      { type: "junction", id: "J_REVERSE_RETURN", x: branchX2, y: returnY },
    ],
  };
}

export function generateSimpleFmReceiverSpec(parameters: SimpleFmReceiverParameters): CircuitSpec {
  validateSimpleFmReceiverParameters(parameters);

  const {
    source,
    switch: switchLayout,
    antenna,
    antennaCoupling,
    rfBus,
    tank,
    bias,
    transistor,
    collectorResistor,
    emitterResistor,
    audioCoupling,
    audioOutput,
    returnY,
  } = SIMPLE_FM_RECEIVER_LAYOUT;
  const [sourcePositiveX, sourcePositiveY] = source.positive;
  const [sourceNegativeX, sourceNegativeY] = source.negative;
  const [audioOutputX, audioOutputY] = audioOutput;

  return {
    title: parameters.title ?? "Simple Transistor FM Receiver (Slope Detector)",
    elements: [
      {
        type: "dcsource",
        id: "V1",
        label: "V1",
        value: `${formatNumber(parameters.supplyVoltage)}V`,
        from: [...source.positive],
        to: [...source.negative],
      },
      {
        type: "switch",
        id: "S1",
        label: "S1",
        from: [...switchLayout.from],
        to: [...switchLayout.to],
        closed: parameters.switchClosed ?? true,
      },
      {
        type: "resistor",
        id: "R1",
        label: "R1",
        value: formatResistance(parameters.baseUpperResistanceOhms),
        from: [...bias.upper.from],
        to: [...bias.upper.to],
      },
      {
        type: "resistor",
        id: "R2",
        label: "R2",
        value: formatResistance(parameters.baseLowerResistanceOhms),
        from: [...bias.lower.from],
        to: [...bias.lower.to],
      },
      {
        type: "resistor",
        id: "R3",
        label: "R3",
        value: formatResistance(parameters.collectorResistanceOhms),
        from: [...collectorResistor.from],
        to: [...collectorResistor.to],
      },
      {
        type: "resistor",
        id: "R4",
        label: "R4",
        value: formatResistance(parameters.emitterResistanceOhms),
        from: [...emitterResistor.from],
        to: [...emitterResistor.to],
      },
      {
        type: "capacitor",
        id: "C1",
        label: "C1",
        value: `${formatNumber(parameters.antennaCouplingPicofarads)} pF`,
        from: [...antennaCoupling.from],
        to: [...antennaCoupling.to],
      },
      {
        type: "capacitor",
        id: "C2",
        label: "C2",
        value: `${formatNumber(parameters.tankCapacitancePicofarads)} pF tuning`,
        from: [...tank.capacitor.from],
        to: [...tank.capacitor.to],
      },
      {
        type: "inductor",
        id: "L1",
        label: "L1",
        value: `${formatNumber(parameters.tankInductanceNanohenries)} nH`,
        from: [...tank.inductor.from],
        to: [...tank.inductor.to],
      },
      {
        type: "electrolytic",
        id: "C3",
        label: "C3",
        value: `${formatNumber(parameters.audioCouplingMicrofarads)} µF`,
        from: [...audioCoupling.from],
        to: [...audioCoupling.to],
      },
      {
        type: "npn",
        id: "Q1",
        label: "Q1",
        value: "2N3904",
        at: [...transistor.at],
      },
      {
        type: "antenna",
        id: "ANT1",
        label: "ANT1",
        value: "FM antenna",
        at: [...antenna],
      },
      {
        type: "terminal",
        id: "AUDIO_OUT",
        label: "Audio out",
        at: [...audioOutput],
      },
      {
        type: "ground",
        id: "GND1",
        at: [audioOutputX, returnY],
      },
      {
        type: "wire",
        id: "W_SOURCE_SWITCH",
        points: [[sourcePositiveX, sourcePositiveY], [...switchLayout.from]],
      },
      {
        type: "wire",
        id: "W_SWITCH_VCC",
        points: [[...switchLayout.to], [rfBus.biasX, 80], [transistor.collector[0], 80]],
      },
      {
        type: "wire",
        id: "W_VCC_BIAS",
        points: [[rfBus.biasX, 80], [...bias.upper.from]],
      },
      {
        type: "wire",
        id: "W_VCC_COLLECTOR",
        points: [[transistor.collector[0], 80], [...collectorResistor.from]],
      },
      {
        type: "wire",
        id: "W_R1_BASE",
        points: [[...bias.upper.to], [rfBus.biasX, rfBus.y]],
      },
      {
        type: "wire",
        id: "W_BASE_R2",
        points: [[rfBus.biasX, rfBus.y], [...bias.lower.from]],
      },
      {
        type: "wire",
        id: "W_RF_BASE_BUS",
        points: [
          [rfBus.fromX, rfBus.y],
          [rfBus.tuningCapX, rfBus.y],
          [rfBus.antennaJoinX, rfBus.y],
          [rfBus.biasX, rfBus.y],
          [rfBus.baseX, rfBus.y],
        ],
      },
      {
        type: "wire",
        id: "W_ANTENNA_C1",
        points: [[...antenna], [...antennaCoupling.from]],
      },
      {
        type: "wire",
        id: "W_C1_RF_NODE",
        points: [
          [...antennaCoupling.to],
          [rfBus.antennaJoinX, antennaCoupling.to[1]],
          [rfBus.antennaJoinX, rfBus.y],
        ],
      },
      {
        type: "wire",
        id: "W_RF_L1",
        points: [[rfBus.fromX, rfBus.y], [...tank.inductor.from]],
      },
      {
        type: "wire",
        id: "W_RF_C2",
        points: [[rfBus.tuningCapX, rfBus.y], [...tank.capacitor.from]],
      },
      {
        type: "wire",
        id: "W_L1_RETURN",
        points: [[...tank.inductor.to], [tank.inductor.to[0], returnY]],
      },
      {
        type: "wire",
        id: "W_C2_RETURN",
        points: [[...tank.capacitor.to], [tank.capacitor.to[0], returnY]],
      },
      {
        type: "wire",
        id: "W_R2_RETURN",
        points: [[...bias.lower.to], [bias.lower.to[0], returnY]],
      },
      {
        type: "wire",
        id: "W_COLLECTOR_Q1",
        points: [[...collectorResistor.to], [...transistor.collector]],
      },
      {
        type: "wire",
        id: "W_COLLECTOR_AUDIO",
        points: [[...transistor.collector], [...audioCoupling.from]],
      },
      {
        type: "wire",
        id: "W_AUDIO_OUTPUT",
        points: [[...audioCoupling.to], [audioOutputX, audioOutputY]],
      },
      {
        type: "wire",
        id: "W_Q1_EMITTER",
        points: [[...transistor.emitter], [...emitterResistor.from]],
      },
      {
        type: "wire",
        id: "W_EMITTER_RETURN",
        points: [[...emitterResistor.to], [emitterResistor.to[0], returnY]],
      },
      {
        type: "wire",
        id: "W_SOURCE_RETURN",
        points: [[sourceNegativeX, sourceNegativeY], [40, sourceNegativeY], [40, returnY]],
      },
      {
        type: "wire",
        id: "W_GROUND_RAIL",
        points: [
          [40, returnY],
          [sourceNegativeX, returnY],
          [tank.inductor.to[0], returnY],
          [tank.capacitor.to[0], returnY],
          [bias.lower.to[0], returnY],
          [emitterResistor.to[0], returnY],
          [audioOutputX, returnY],
        ],
      },
      { type: "junction", id: "J_BASE_BIAS_RF", x: rfBus.biasX, y: rfBus.y },
      { type: "junction", id: "J_ANTENNA_TANK", x: rfBus.antennaJoinX, y: rfBus.y },
      { type: "junction", id: "J_L1_TANK", x: rfBus.fromX, y: rfBus.y },
      { type: "junction", id: "J_C2_TANK", x: rfBus.tuningCapX, y: rfBus.y },
      { type: "junction", id: "J_L1_RETURN", x: tank.inductor.to[0], y: returnY },
      { type: "junction", id: "J_C2_RETURN", x: tank.capacitor.to[0], y: returnY },
      { type: "junction", id: "J_R2_RETURN", x: bias.lower.to[0], y: returnY },
      { type: "junction", id: "J_EMITTER_RETURN", x: emitterResistor.to[0], y: returnY },
      { type: "junction", id: "J_SOURCE_RETURN", x: 40, y: returnY },
    ],
  };
}

export function generateFixedVoltageDividerCode(
  parameters: FixedVoltageDividerParameters,
): string {
  return JSON.stringify(generateFixedVoltageDividerSpec(parameters), null, 2);
}

export function generateCapacitorLedCode(parameters: CapacitorLedParameters): string {
  return JSON.stringify(generateCapacitorLedSpec(parameters), null, 2);
}

export function generateRlParallelNetworkCode(parameters: RlParallelNetworkParameters): string {
  return JSON.stringify(generateRlParallelNetworkSpec(parameters), null, 2);
}

export function generateThreeBranchParallelResistorCode(
  parameters: ThreeBranchParallelResistorParameters,
): string {
  return JSON.stringify(generateThreeBranchParallelResistorSpec(parameters), null, 2);
}

export function generateTwoLoopKvlResistorCode(parameters: TwoLoopKvlResistorParameters): string {
  return JSON.stringify(generateTwoLoopKvlResistorSpec(parameters), null, 2);
}

export function generateHalfWaveAcToDcCode(parameters: HalfWaveAcToDcParameters): string {
  return JSON.stringify(generateHalfWaveAcToDcSpec(parameters), null, 2);
}

export function generateMultistageDcDistributionCode(
  parameters: MultistageDcDistributionParameters,
): string {
  return JSON.stringify(generateMultistageDcDistributionSpec(parameters), null, 2);
}

export function generateCombinedSeriesParallelResistorCode(
  parameters: CombinedSeriesParallelResistorParameters,
): string {
  return JSON.stringify(generateCombinedSeriesParallelResistorSpec(parameters), null, 2);
}

export function generateBasicDiodeLedSeriesCode(parameters: BasicDiodeLedSeriesParameters): string {
  return JSON.stringify(generateBasicDiodeLedSeriesSpec(parameters), null, 2);
}

export function generateForwardReversePnJunctionCode(
  parameters: ForwardReversePnJunctionParameters,
): string {
  return JSON.stringify(generateForwardReversePnJunctionSpec(parameters), null, 2);
}

export function generateSimpleFmReceiverCode(parameters: SimpleFmReceiverParameters): string {
  return JSON.stringify(generateSimpleFmReceiverSpec(parameters), null, 2);
}
