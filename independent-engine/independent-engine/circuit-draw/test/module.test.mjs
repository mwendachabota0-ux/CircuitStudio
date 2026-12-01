import assert from "node:assert/strict";
import { test } from "node:test";
import CircuitDraw, { CircuitDraw as NamedCircuitDraw } from "@workspace/circuit-draw";

test("the public ES module exposes the renderer and validation API", () => {
  assert.equal(NamedCircuitDraw, CircuitDraw);
  assert.equal(typeof CircuitDraw.render, "function");
  assert.equal(typeof CircuitDraw.validate, "function");

  const spec = {
    title: "LED and resistor",
    elements: [
      { type: "battery", from: [100, 80], to: [100, 260], label: "B1", value: "9V" },
      { type: "resistor", from: [100, 80], to: [260, 80], label: "R1", value: "1k" },
      { type: "led", from: [260, 80], to: [260, 260], label: "D1" },
      { type: "wire", points: [[100, 260], [260, 260]] },
    ],
  };

  assert.deepEqual(CircuitDraw.validate(spec).errors, []);
  assert.match(CircuitDraw.render(spec), /^<svg/);
});

test("explains how to correct a wrapped CircuitSpec", () => {
  const report = CircuitDraw.validate({ spec: { elements: [] } });

  assert.equal(report.errors.length, 1);
  assert.match(report.errors[0], /top-level "elements" array/);
  assert.match(report.errors[0], /pass only the inner spec object/);
});

test("routes and preserves an arbitrary transistor motor-driver topology", () => {
  const spec = {
    title: "NPN Motor Driver",
    elements: [
      { type: "battery", id: "B1", value: "9 V", from: [80, 100], to: [80, 300] },
      { type: "motor", id: "M1", value: "DC motor", from: [420, 100], to: [420, 180] },
      { type: "npn", id: "Q1", value: "NPN", at: [420, 280] },
      { type: "diode", id: "D1", value: "Flyback", from: [480, 180], to: [480, 100] },
      { type: "resistor", id: "R1", value: "1 kΩ", from: [220, 280], to: [320, 280] },
      { type: "terminal", id: "CTRL", at: [140, 280] },
      { type: "ground", id: "GND", at: [445, 380] },
    ],
  };
  const topology = {
    nets: [
      {
        id: "SUPPLY",
        pins: [
          { elementId: "B1", pin: "+" },
          { elementId: "M1", pin: "1" },
          { elementId: "D1", pin: "K" },
        ],
      },
      {
        id: "MOTOR_LOW",
        pins: [
          { elementId: "M1", pin: "2" },
          { elementId: "Q1", pin: "C" },
          { elementId: "D1", pin: "A" },
        ],
      },
      {
        id: "RETURN",
        pins: [
          { elementId: "B1", pin: "-" },
          { elementId: "Q1", pin: "E" },
          { elementId: "GND", pin: "1" },
        ],
      },
      {
        id: "CONTROL",
        pins: [
          { elementId: "CTRL", pin: "1" },
          { elementId: "R1", pin: "1" },
        ],
      },
      {
        id: "BASE",
        pins: [
          { elementId: "R1", pin: "2" },
          { elementId: "Q1", pin: "B" },
        ],
      },
    ],
    unconnectedPins: [],
  };

  const result = CircuitDraw.materializeTopology(spec, topology);
  assert.deepEqual(Array.from(result.errors), []);
  assert.deepEqual(Array.from(result.warnings), []);
  assert.deepEqual(Array.from(CircuitDraw.validate(result.spec).errors), []);
  assert.match(CircuitDraw.render(result.spec), /^<svg/);
  assert.ok(result.spec.elements.filter((element) => element.type === "wire").length > 0);

  const netlist = CircuitDraw.netlist(result.spec);
  const netFor = (pin) => netlist.nets.find((net) => net.pins.includes(pin));
  assert.equal(netFor("B1.+"), netFor("M1.1"));
  assert.equal(netFor("B1.+"), netFor("D1.K"));
  assert.equal(netFor("M1.2"), netFor("Q1.C"));
  assert.equal(netFor("M1.2"), netFor("D1.A"));
  assert.equal(netFor("B1.-"), netFor("Q1.E"));
  assert.equal(netFor("B1.-")?.name, "GND");
  assert.equal(netFor("R1.2"), netFor("Q1.B"));
  assert.notEqual(netFor("B1.+"), netFor("B1.-"));
});
