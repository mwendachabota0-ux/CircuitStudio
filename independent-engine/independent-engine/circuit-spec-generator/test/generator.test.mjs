import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateCapacitorLedCode,
  generateCapacitorLedSpec,
  generateBasicDiodeLedSeriesCode,
  generateBasicDiodeLedSeriesSpec,
  generateCombinedSeriesParallelResistorCode,
  generateCombinedSeriesParallelResistorSpec,
  generateFixedVoltageDividerCode,
  generateFixedVoltageDividerSpec,
  generateForwardReversePnJunctionCode,
  generateForwardReversePnJunctionSpec,
  generateHalfWaveAcToDcCode,
  generateHalfWaveAcToDcSpec,
  generateMultistageDcDistributionCode,
  generateMultistageDcDistributionSpec,
  generateRlParallelNetworkCode,
  generateRlParallelNetworkSpec,
  generateSimpleFmReceiverCode,
  generateSimpleFmReceiverSpec,
  generateThreeBranchParallelResistorCode,
  generateThreeBranchParallelResistorSpec,
  generateTwoLoopKvlResistorCode,
  generateTwoLoopKvlResistorSpec,
} from "../src/index.ts";
import CircuitDraw from "../../circuit-draw/src/index.js";

test("generates a renderable fixed-divider CircuitSpec from electrical parameters", () => {
  const spec = generateFixedVoltageDividerSpec({
    supplyVoltage: 9,
    upperResistanceOhms: 1000,
    lowerResistanceOhms: 2000,
  });

  assert.equal(spec.title, "Fixed Voltage Divider");
  assert.equal(spec.elements.find((element) => element.id === "B1")?.value, "9V");
  assert.equal(spec.elements.find((element) => element.id === "S1")?.closed, true);
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "1 kΩ");
  assert.equal(spec.elements.find((element) => element.id === "R2")?.value, "2 kΩ");
  assert.deepEqual(spec.elements.find((element) => element.id === "J_DIVIDER"), {
    type: "junction",
    id: "J_DIVIDER",
    x: 380,
    y: 80,
  });
  assert.deepEqual(CircuitDraw.validate(spec).errors, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const parsedCode = JSON.parse(generateFixedVoltageDividerCode({
    supplyVoltage: 9,
    upperResistanceOhms: 1000,
    lowerResistanceOhms: 2000,
  }));
  assert.deepEqual(parsedCode, spec);
});

test("supports parameter overrides and an open switch", () => {
  const spec = generateFixedVoltageDividerSpec({
    title: "Test Divider",
    supplyVoltage: 12,
    upperResistanceOhms: 4700,
    lowerResistanceOhms: 10000,
    switchClosed: false,
  });

  assert.equal(spec.title, "Test Divider");
  assert.equal(spec.elements.find((element) => element.id === "B1")?.value, "12V");
  assert.equal(spec.elements.find((element) => element.id === "S1")?.closed, false);
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "4.7 kΩ");
  assert.equal(spec.elements.find((element) => element.id === "R2")?.value, "10 kΩ");
});

test("generates a polarized capacitor-discharge LED CircuitSpec", () => {
  const spec = generateCapacitorLedSpec({
    supplyVoltage: 9,
    capacitanceMicrofarads: 1000,
    chargeResistanceOhms: 1000,
    dischargeResistanceOhms: 1000,
  });

  const capacitor = spec.elements.find((element) => element.id === "C1");
  assert.deepEqual(capacitor?.from, [260, 260]);
  assert.deepEqual(capacitor?.to, [260, 340]);
  assert.equal(capacitor?.value, "1000 µF");
  assert.equal(spec.elements.find((element) => element.id === "S1")?.closed, true);

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const positiveCapacitorNet = netlist.nets.find((net) => net.pins.includes("C1.+"));
  const negativeCapacitorNet = netlist.nets.find((net) => net.pins.includes("C1.-"));
  assert.ok(positiveCapacitorNet?.pins.includes("R1.2"));
  assert.ok(negativeCapacitorNet?.pins.includes("B1.-"));
  assert.ok(negativeCapacitorNet?.pins.includes("D1.K"));

  const parsedCode = JSON.parse(generateCapacitorLedCode({
    supplyVoltage: 9,
    capacitanceMicrofarads: 1000,
    chargeResistanceOhms: 1000,
    dischargeResistanceOhms: 1000,
  }));
  assert.deepEqual(parsedCode, spec);
});

test("generates an RL network with R2 and L1 in parallel after R1", () => {
  const spec = generateRlParallelNetworkSpec({
    supplyVoltage: 12,
    seriesResistanceOhms: 220,
    parallelResistanceOhms: 330,
    inductanceMillihenries: 100,
  });

  assert.equal(spec.title, "RL Parallel Network");
  assert.equal(spec.elements.find((element) => element.id === "V1")?.type, "dcsource");
  assert.equal(spec.elements.find((element) => element.id === "V1")?.value, "12V");
  assert.equal(spec.elements.find((element) => element.id === "S1")?.closed, true);
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "220 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R2")?.value, "330 Ω");
  assert.equal(spec.elements.find((element) => element.id === "L1")?.value, "100 mH");
  assert.deepEqual(spec.elements.find((element) => element.id === "V1")?.from, [80, 100]);
  assert.deepEqual(spec.elements.find((element) => element.id === "V1")?.to, [80, 180]);
  assert.deepEqual(spec.elements.find((element) => element.id === "J_PARALLEL_TOP"), {
    type: "junction",
    id: "J_PARALLEL_TOP",
    x: 430,
    y: 80,
  });

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const resistorTopNet = netlist.nets.find((net) => net.pins.includes("R2.1"));
  const resistorBottomNet = netlist.nets.find((net) => net.pins.includes("R2.2"));
  assert.ok(resistorTopNet?.pins.includes("L1.1"));
  assert.ok(resistorBottomNet?.pins.includes("L1.2"));
  assert.ok(resistorTopNet?.pins.includes("R1.2"));

  const parsedCode = JSON.parse(generateRlParallelNetworkCode({
    supplyVoltage: 12,
    seriesResistanceOhms: 220,
    parallelResistanceOhms: 330,
    inductanceMillihenries: 100,
  }));
  assert.deepEqual(parsedCode, spec);
});

test("generates three parallel resistor branches with shared KCL nodes", () => {
  const parameters = {
    supplyVoltage: 12,
    resistance1Ohms: 220,
    resistance2Ohms: 330,
    resistance3Ohms: 470,
  };
  const spec = generateThreeBranchParallelResistorSpec(parameters);

  assert.equal(spec.title, "Three-Branch Parallel Resistor Network (KCL)");
  assert.equal(spec.elements.find((element) => element.id === "V1")?.value, "12V");
  assert.equal(spec.elements.find((element) => element.id === "S1")?.closed, true);
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "220 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R2")?.value, "330 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R3")?.value, "470 Ω");

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const topNet = netlist.nets.find((net) => net.pins.includes("R1.1"));
  const returnNet = netlist.nets.find((net) => net.pins.includes("R1.2"));
  assert.ok(topNet?.pins.includes("R2.1"));
  assert.ok(topNet?.pins.includes("R3.1"));
  assert.ok(returnNet?.pins.includes("R2.2"));
  assert.ok(returnNet?.pins.includes("R3.2"));
  assert.notEqual(topNet, returnNet);

  const parsedCode = JSON.parse(generateThreeBranchParallelResistorCode(parameters));
  assert.deepEqual(parsedCode, spec);
});

test("generates a series-plus-parallel two-loop resistor network for KVL", () => {
  const parameters = {
    supplyVoltage: 12,
    resistance1Ohms: 100,
    resistance2Ohms: 220,
    resistance3Ohms: 330,
  };
  const spec = generateTwoLoopKvlResistorSpec(parameters);

  assert.equal(spec.title, "Two-Loop Resistor Network (KVL)");
  assert.equal(spec.elements.find((element) => element.id === "V1")?.value, "12V");
  assert.equal(spec.elements.find((element) => element.id === "S1")?.closed, true);
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "100 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R2")?.value, "220 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R3")?.value, "330 Ω");

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const r1OutputNet = netlist.nets.find((net) => net.pins.includes("R1.2"));
  const returnNet = netlist.nets.find((net) => net.pins.includes("R2.2"));
  assert.ok(r1OutputNet?.pins.includes("R2.1"));
  assert.ok(r1OutputNet?.pins.includes("R3.1"));
  assert.ok(returnNet?.pins.includes("R3.2"));
  assert.notEqual(r1OutputNet, returnNet);

  const parsedCode = JSON.parse(generateTwoLoopKvlResistorCode(parameters));
  assert.deepEqual(parsedCode, spec);
});

test("generates a filtered half-wave AC-to-DC converter with correct polarity", () => {
  const parameters = {
    inputVoltageRms: 12,
    capacitanceMicrofarads: 1000,
    loadResistanceOhms: 1000,
  };
  const spec = generateHalfWaveAcToDcSpec(parameters);

  assert.equal(spec.title, "Half-Wave AC-to-DC Converter");
  assert.equal(spec.elements.find((element) => element.id === "AC1")?.value, "12V AC");
  assert.equal(spec.elements.find((element) => element.id === "C1")?.value, "1000 µF / 25 V");
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "1 kΩ");

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const dcPositiveNet = netlist.nets.find((net) => net.pins.includes("D1.K"));
  const dcReturnNet = netlist.nets.find((net) => net.pins.includes("C1.-"));
  assert.ok(dcPositiveNet?.pins.includes("C1.+"));
  assert.ok(dcPositiveNet?.pins.includes("R1.1"));
  assert.ok(dcReturnNet?.pins.includes("R1.2"));
  assert.ok(dcReturnNet?.pins.includes("AC1.2"));
  assert.notEqual(dcPositiveNet, dcReturnNet);

  const parsedCode = JSON.parse(generateHalfWaveAcToDcCode(parameters));
  assert.deepEqual(parsedCode, spec);
});

test("generates multistage series-parallel distribution branches and switch returns", () => {
  const parameters = {
    supplyVoltage: 24,
    resistance1Ohms: 100,
    resistance2Ohms: 220,
    resistance3Ohms: 330,
    resistance4Ohms: 470,
    resistance5Ohms: 1000,
  };
  const spec = generateMultistageDcDistributionSpec(parameters);

  assert.equal(spec.title, "Multistage DC Power Distribution Network");
  assert.equal(spec.elements.find((element) => element.id === "V1")?.value, "24V");
  assert.equal(spec.elements.find((element) => element.id === "S1")?.closed, true);
  assert.equal(spec.elements.find((element) => element.id === "S2")?.closed, true);
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "100 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R2")?.value, "220 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R3")?.value, "330 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R4")?.value, "470 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R5")?.value, "1 kΩ");

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const branchFeedNet = netlist.nets.find((net) => net.pins.includes("R1.2"));
  const firstBranchMiddleNet = netlist.nets.find((net) => net.pins.includes("R2.2"));
  const secondBranchMiddleNet = netlist.nets.find((net) => net.pins.includes("R4.2"));
  const branchReturnNet = netlist.nets.find((net) => net.pins.includes("R3.2"));
  const sourceReturnNet = netlist.nets.find((net) => net.pins.includes("V1.-"));
  assert.ok(branchFeedNet?.pins.includes("R2.1"));
  assert.ok(branchFeedNet?.pins.includes("R4.1"));
  assert.ok(firstBranchMiddleNet?.pins.includes("R3.1"));
  assert.ok(secondBranchMiddleNet?.pins.includes("R5.1"));
  assert.ok(branchReturnNet?.pins.includes("R5.2"));
  assert.ok(branchReturnNet?.pins.includes("S2.1"));
  assert.ok(sourceReturnNet?.pins.includes("S2.2"));

  const parsedCode = JSON.parse(generateMultistageDcDistributionCode(parameters));
  assert.deepEqual(parsedCode, spec);
});

test("generates combined series-parallel branches with nested R4/R5 split", () => {
  const parameters = {
    supplyVoltage: 12,
    resistance1Ohms: 100,
    resistance2Ohms: 220,
    resistance3Ohms: 330,
    resistance4Ohms: 470,
    resistance5Ohms: 1000,
  };
  const spec = generateCombinedSeriesParallelResistorSpec(parameters);

  assert.equal(spec.title, "Combined Series-Parallel Resistor Network");
  assert.equal(spec.elements.find((element) => element.id === "V1")?.value, "12V");
  assert.equal(spec.elements.find((element) => element.id === "S1")?.closed, true);
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "100 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R2")?.value, "220 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R3")?.value, "330 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R4")?.value, "470 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R5")?.value, "1 kΩ");
  assert.deepEqual(spec.elements.find((element) => element.id === "W_MAIN_SECONDARY_BRANCH")?.points, [
    [430, 80],
    [600, 80],
  ]);
  assert.deepEqual(spec.elements.find((element) => element.id === "W_SECONDARY_TOP_BUS")?.points, [
    [600, 80],
    [650, 80],
    [800, 80],
  ]);

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const mainFeedNet = netlist.nets.find((net) => net.pins.includes("R1.2"));
  const seriesMidNet = netlist.nets.find((net) => net.pins.includes("R2.2"));
  const commonReturnNet = netlist.nets.find((net) => net.pins.includes("R3.2"));
  assert.ok(mainFeedNet?.pins.includes("R2.1"));
  assert.ok(mainFeedNet?.pins.includes("R4.1"));
  assert.ok(mainFeedNet?.pins.includes("R5.1"));
  assert.ok(seriesMidNet?.pins.includes("R3.1"));
  assert.ok(!seriesMidNet?.pins.includes("R4.1"));
  assert.ok(commonReturnNet?.pins.includes("R4.2"));
  assert.ok(commonReturnNet?.pins.includes("R5.2"));

  const openSpec = generateCombinedSeriesParallelResistorSpec({
    ...parameters,
    switchClosed: false,
  });
  assert.equal(openSpec.elements.find((element) => element.id === "S1")?.closed, false);

  const parsedCode = JSON.parse(generateCombinedSeriesParallelResistorCode(parameters));
  assert.deepEqual(parsedCode, spec);
});

test("generates a forward-oriented silicon diode and LED series circuit", () => {
  const parameters = {
    supplyVoltage: 9,
    resistanceOhms: 1000,
  };
  const spec = generateBasicDiodeLedSeriesSpec(parameters);

  assert.equal(spec.title, "Basic Semiconductor Diode and LED Series Circuit");
  assert.equal(spec.elements.find((element) => element.id === "V1")?.value, "9V");
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "1 kΩ");
  assert.equal(spec.elements.find((element) => element.id === "D1")?.value, "1N4007");
  assert.equal(spec.elements.find((element) => element.id === "D2")?.value, "Red LED");
  assert.deepEqual(spec.elements.find((element) => element.id === "D1")?.from, [450, 80]);
  assert.deepEqual(spec.elements.find((element) => element.id === "D1")?.to, [510, 80]);
  assert.deepEqual(spec.elements.find((element) => element.id === "D2")?.from, [590, 80]);
  assert.deepEqual(spec.elements.find((element) => element.id === "D2")?.to, [650, 80]);

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const inputNet = netlist.nets.find((net) => net.pins.includes("V1.+"));
  const switchOutputNet = netlist.nets.find((net) => net.pins.includes("S1.2"));
  const resistorOutputNet = netlist.nets.find((net) => net.pins.includes("R1.2"));
  const diodeOutputNet = netlist.nets.find((net) => net.pins.includes("D1.K"));
  const returnNet = netlist.nets.find((net) => net.pins.includes("D2.K"));
  assert.ok(inputNet?.pins.includes("S1.1"));
  assert.ok(switchOutputNet?.pins.includes("R1.1"));
  assert.ok(resistorOutputNet?.pins.includes("D1.A"));
  assert.ok(diodeOutputNet?.pins.includes("D2.A"));
  assert.ok(returnNet?.pins.includes("V1.-"));

  const openSpec = generateBasicDiodeLedSeriesSpec({
    ...parameters,
    switchClosed: false,
  });
  assert.equal(openSpec.elements.find((element) => element.id === "S1")?.closed, false);

  const parsedCode = JSON.parse(generateBasicDiodeLedSeriesCode(parameters));
  assert.deepEqual(parsedCode, spec);
});

test("generates parallel forward- and reverse-biased diode branches", () => {
  const parameters = {
    supplyVoltage: 12,
    forwardSeriesResistanceOhms: 1000,
    forwardLedResistanceOhms: 470,
    reverseSeriesResistanceOhms: 1000,
    reverseLedResistanceOhms: 470,
  };
  const spec = generateForwardReversePnJunctionSpec(parameters);

  assert.equal(spec.title, "Forward and Reverse Biased PN Junction Diode Network");
  assert.equal(spec.elements.find((element) => element.id === "V1")?.value, "12V");
  assert.equal(spec.elements.find((element) => element.id === "S1")?.closed, true);
  assert.equal(spec.elements.find((element) => element.id === "R1")?.value, "1 kΩ");
  assert.equal(spec.elements.find((element) => element.id === "R2")?.value, "1 kΩ");
  assert.equal(spec.elements.find((element) => element.id === "R3")?.value, "470 Ω");
  assert.equal(spec.elements.find((element) => element.id === "R4")?.value, "470 Ω");
  assert.deepEqual(spec.elements.find((element) => element.id === "D1")?.from, [360, 260]);
  assert.deepEqual(spec.elements.find((element) => element.id === "D1")?.to, [360, 320]);
  assert.deepEqual(spec.elements.find((element) => element.id === "D2")?.from, [650, 320]);
  assert.deepEqual(spec.elements.find((element) => element.id === "D2")?.to, [650, 260]);

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const forwardAfterR1 = netlist.nets.find((net) => net.pins.includes("R1.2"));
  const forwardAfterD1 = netlist.nets.find((net) => net.pins.includes("D1.K"));
  const forwardBeforeReturn = netlist.nets.find((net) => net.pins.includes("R3.2"));
  const reverseAfterR2 = netlist.nets.find((net) => net.pins.includes("R2.2"));
  const reverseAfterD2 = netlist.nets.find((net) => net.pins.includes("D2.A"));
  const commonReturn = netlist.nets.find((net) => net.pins.includes("LED1.K"));
  assert.ok(forwardAfterR1?.pins.includes("D1.A"));
  assert.ok(forwardAfterD1?.pins.includes("R3.1"));
  assert.ok(forwardBeforeReturn?.pins.includes("LED1.A"));
  assert.ok(reverseAfterR2?.pins.includes("D2.K"));
  assert.ok(reverseAfterD2?.pins.includes("R4.1"));
  assert.ok(commonReturn?.pins.includes("LED2.K"));
  assert.ok(commonReturn?.pins.includes("V1.-"));

  const parsedCode = JSON.parse(generateForwardReversePnJunctionCode(parameters));
  assert.deepEqual(parsedCode, spec);
});

test("generates a transistor FM slope-detector front end with tuned input", () => {
  const parameters = {
    supplyVoltage: 9,
    baseUpperResistanceOhms: 100000,
    baseLowerResistanceOhms: 22000,
    collectorResistanceOhms: 4700,
    emitterResistanceOhms: 1000,
    antennaCouplingPicofarads: 5,
    tankInductanceNanohenries: 100,
    tankCapacitancePicofarads: 27,
    audioCouplingMicrofarads: 10,
  };
  const spec = generateSimpleFmReceiverSpec(parameters);

  assert.equal(spec.title, "Simple Transistor FM Receiver (Slope Detector)");
  assert.equal(spec.elements.find((element) => element.id === "Q1")?.type, "npn");
  assert.equal(spec.elements.find((element) => element.id === "Q1")?.value, "2N3904");
  assert.deepEqual(spec.elements.find((element) => element.id === "Q1")?.at, [400, 260]);
  assert.equal(spec.elements.find((element) => element.id === "L1")?.value, "100 nH");
  assert.equal(spec.elements.find((element) => element.id === "C2")?.value, "27 pF tuning");
  assert.equal(spec.elements.find((element) => element.id === "AUDIO_OUT")?.label, "Audio out");

  const report = CircuitDraw.validate(spec);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);

  const netlist = CircuitDraw.netlist(spec);
  const baseNet = netlist.nets.find((net) => net.pins.includes("Q1.B"));
  const collectorNet = netlist.nets.find((net) => net.pins.includes("Q1.C"));
  const emitterNet = netlist.nets.find((net) => net.pins.includes("Q1.E"));
  const returnNet = netlist.nets.find((net) => net.pins.includes("V1.-"));
  const antennaNet = netlist.nets.find((net) => net.pins.includes("ANT1.1"));
  const groundNet = netlist.nets.find((net) => net.name === "GND");
  assert.ok(baseNet?.pins.includes("C1.2"));
  assert.ok(baseNet?.pins.includes("L1.1"));
  assert.ok(baseNet?.pins.includes("C2.1"));
  assert.ok(collectorNet?.pins.includes("R3.2"));
  assert.ok(collectorNet?.pins.includes("C3.+"));
  assert.ok(emitterNet?.pins.includes("R4.1"));
  assert.ok(returnNet?.pins.includes("L1.2"));
  assert.ok(returnNet?.pins.includes("C2.2"));
  assert.ok(antennaNet?.pins.includes("C1.1"));
  assert.ok(!antennaNet?.pins.includes("V1.-"));
  assert.ok(groundNet?.pins.includes("V1.-"));
  assert.ok(groundNet?.pins.includes("C2.2"));
  assert.ok(!groundNet?.pins.includes("ANT1.1"));

  const parsedCode = JSON.parse(generateSimpleFmReceiverCode(parameters));
  assert.deepEqual(parsedCode, spec);
});

test("rejects missing and invalid electrical parameters", () => {
  assert.throws(
    () => generateFixedVoltageDividerSpec(null),
    /parameters are required/,
  );
  assert.throws(
    () => generateFixedVoltageDividerSpec({
      supplyVoltage: 9,
      upperResistanceOhms: 0,
      lowerResistanceOhms: 2000,
    }),
    /upperResistanceOhms must be a positive finite number/,
  );
  assert.throws(
    () => generateFixedVoltageDividerSpec({
      supplyVoltage: Number.NaN,
      upperResistanceOhms: 1000,
      lowerResistanceOhms: 2000,
    }),
    /supplyVoltage must be a positive finite number/,
  );
  assert.throws(
    () => generateRlParallelNetworkSpec({
      supplyVoltage: 12,
      seriesResistanceOhms: 220,
      parallelResistanceOhms: 330,
      inductanceMillihenries: 0,
    }),
    /inductanceMillihenries must be a positive finite number/,
  );
  assert.throws(
    () => generateThreeBranchParallelResistorSpec({
      supplyVoltage: 12,
      resistance1Ohms: 220,
      resistance2Ohms: 0,
      resistance3Ohms: 470,
    }),
    /resistance2Ohms must be a positive finite number/,
  );
  assert.throws(
    () => generateTwoLoopKvlResistorSpec({
      supplyVoltage: 12,
      resistance1Ohms: 100,
      resistance2Ohms: 220,
      resistance3Ohms: -1,
    }),
    /resistance3Ohms must be a positive finite number/,
  );
  assert.throws(
    () => generateHalfWaveAcToDcSpec({
      inputVoltageRms: 12,
      capacitanceMicrofarads: 0,
      loadResistanceOhms: 1000,
    }),
    /capacitanceMicrofarads must be a positive finite number/,
  );
  assert.throws(
    () => generateMultistageDcDistributionSpec({
      supplyVoltage: 24,
      resistance1Ohms: 100,
      resistance2Ohms: 220,
      resistance3Ohms: 330,
      resistance4Ohms: 470,
      resistance5Ohms: 1000,
      switch2Closed: "yes",
    }),
    /switch2Closed must be a boolean/,
  );
  assert.throws(
    () => generateCombinedSeriesParallelResistorSpec({
      supplyVoltage: 12,
      resistance1Ohms: 100,
      resistance2Ohms: 220,
      resistance3Ohms: 330,
      resistance4Ohms: 0,
      resistance5Ohms: 1000,
    }),
    /resistance4Ohms must be a positive finite number/,
  );
  assert.throws(
    () => generateBasicDiodeLedSeriesSpec({
      supplyVoltage: 9,
      resistanceOhms: 0,
    }),
    /resistanceOhms must be a positive finite number/,
  );
  assert.throws(
    () => generateForwardReversePnJunctionSpec({
      supplyVoltage: 12,
      forwardSeriesResistanceOhms: 1000,
      forwardLedResistanceOhms: 470,
      reverseSeriesResistanceOhms: 1000,
      reverseLedResistanceOhms: -1,
    }),
    /reverseLedResistanceOhms must be a positive finite number/,
  );
  assert.throws(
    () => generateSimpleFmReceiverSpec({
      supplyVoltage: 9,
      baseUpperResistanceOhms: 100000,
      baseLowerResistanceOhms: 22000,
      collectorResistanceOhms: 4700,
      emitterResistanceOhms: 1000,
      antennaCouplingPicofarads: 5,
      tankInductanceNanohenries: 0,
      tankCapacitancePicofarads: 27,
      audioCouplingMicrofarads: 10,
    }),
    /tankInductanceNanohenries must be a positive finite number/,
  );
});
