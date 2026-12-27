/**
 * H-Toolbelt — plan and simulated host regressions.
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { afterEach, expect, it, vi } from "vitest";
import { planEasing } from "./shared/easing-plan";
import type { Sample, Target } from "./shared/easing-plan";
import type { Bezier } from "./shared/easing";
import { EASING_PRESETS } from "./shared/easing";
import { inspectEasing, applyEasing } from "./jsx/aeft/easing";

const linear: Bezier = [0, 0, 1, 1];
const curve: Bezier = [.25, .5, .75, .9];
function target(...values: Sample["value"][]): Target {
  return { label: "A", count: values.length, refusal: "", keys: values.map((value, i) => ({
    index: i+1, value, time: i*i, holdIn: false, holdOut: false, curvedIn: false, curvedOut: false,
  })) };
}

it("uses local signed secants and independent pairs", () => {
  const plan = planEasing([target(5, 2), target(1, 3, 18)], curve, "each");
  expect(plan.segments).toBe(3);
  expect(plan.runs[0].segments[0].ease.out.speed).toBe(-6);
  expect(plan.runs[1].segments.map(s => s.ease.out.speed)).toEqual([4, 10]);
  expect(planEasing([target(0, 1)], linear, "pass").segments).toBe(0);
});
it("splits gaps and reports isolated keys", () => {
  const t = target(1,2,3,4,5,6,7,8);
  t.keys = t.keys.filter(k => k.index !== 2 && k.index !== 5);
  t.count = t.keys.length;
  const plan = planEasing([t], linear, "each");
  expect(plan.groups).toBe(3);
  expect(plan.runs.map(r => r.segments[0].start.index)).toEqual([3,6]);
  expect(plan.skipped.join()).toContain("Isolated");
  expect(planEasing([t], linear, "pass").segments).toBe(2);
});
it("keeps near-vertical value handles within the unit interval", () => {
  const s = planEasing([target(0,1)], [.00001,.6,1,.8], "each").runs[0].segments[0];
  expect(s.ease.out.speed * s.ease.out.influence / 100).toBeCloseTo(.6);
  expect(1 - s.ease.in.speed * s.ease.in.influence / 100).toBeCloseTo(.8);
});
it("applies unequal rates to a straight spatial path with a distinct corner", () => {
  const t = target([0,0],[3,4],[21,28],[21,31]);
  const run = planEasing([t], linear, "pass").runs[0].segments;
  expect(run[0].rate).toBe(5);
  expect(run[1].rate).toBe(10);
  expect(run[0].ease.in.speed).toBeCloseTo(20/3);
  expect(run[1].ease.out.speed).toBe(run[0].ease.in.speed);
  expect(run[1].ease.in.speed).toBe(0);
  expect(run[2].ease.out.speed).toBe(0);
});
it.each(EASING_PRESETS)("keeps pass-through monotone and C1 for $label", preset => {
  for (const sign of [-1,1]) {
    const t = target(...[0,2,45,46,46,20,12].map(v => sign*v));
    const { segments } = planEasing([t], preset.bezier, "pass").runs[0];
    let previous = NaN;
    for (const s of segments) {
      const dt = s.end.time - s.start.time;
      const a = dt*s.ease.out.speed/3, b = s.delta - dt*s.ease.in.speed/3;
      const value = (u: number) => 3*u*(1-u)**2*a + 3*u*u*(1-u)*b + u**3*s.delta;
      const h = 1e-7;
      if (Number.isFinite(previous)) expect(value(h)/(h*dt)).toBeCloseTo(previous, 4);
      previous = (s.delta - value(1-h))/(h*dt);
      for (let n = 1; n <= 100; n++) {
        const step = value(n/100) - value((n-1)/100);
        expect(s.delta === 0 ? -Math.abs(step) : step*Math.sign(s.delta)).toBeGreaterThanOrEqual(-1e-10);
      }
    }
  }
});
it("keeps nonzero speed on straight paths and stops at corners and reversals", () => {
  const path = target([0,0],[3,4],[12,16],[16,13],[12,16]);
  const s = planEasing([path], linear, "pass").runs[0].segments;
  expect(s.map(part => part.ease.in.speed)).toEqual([5,0,0,5/7]);
  expect(s[0].ease.in.speed).toBe(s[1].ease.out.speed);
  expect(planEasing([target(2,5,1)], linear, "pass").stops).toBe(1);
});

class Ease {
  constructor(public speed: number, public influence: number) {}
}
function property(spatial = false, depth?: number, total = 4) {
  const values = spatial ? [[0,0],[2,0],[7,0],[7,5]].map(xy =>
    depth === undefined ? xy : [...xy, depth]) : [0,2,7,5];
  values.length = total;
  const tangent = (_i: number) => depth === undefined ? [0,0] : [0,0,0];
  const groups = [{ name: "Transform", matchName: "ADBE Transform Group" }];
  const states = values.map(() => ({ incoming: 1, outgoing: 1, left: new Ease(7,20), right: new Ease(6,40) }));
  return {
    name: spatial ? "Position" : "Opacity", propertyType: 1,
    propertyValueType: spatial ? (depth === undefined ? 6415 : 6413) : 6417,
    matchName: spatial ? "ADBE Position" : "ADBE Opacity",
    groups, get propertyDepth() { return groups.length + 1; },
    propertyGroup: (up: number) => groups[up-1],
    isSpatial: spatial, isSeparationLeader: spatial, isSeparationFollower: false, dimensionsSeparated: false,
    canVaryOverTime: true, expression: "", numKeys: total,
    selectedKeys: [1,2,3], states, values, isInterpolationTypeValid: () => true,
    keyTemporalAutoBezier: () => false, keyTemporalContinuous: () => false,
    keyRoving: () => false, keyInSpatialTangent: tangent, keyOutSpatialTangent: tangent,
    keyValue(i: number) { return this.values[i-1]; }, keyTime: (i: number) => i*i,
    keyInInterpolationType: (i: number) => states[i-1].incoming,
    keyOutInterpolationType: (i: number) => states[i-1].outgoing,
    keyInTemporalEase: (i: number) => [states[i-1].left],
    keyOutTemporalEase: (i: number) => [states[i-1].right],
    setInterpolationTypeAtKey: vi.fn((i: number, incoming: number, outgoing: number) => {
      Object.assign(states[i-1], { incoming, outgoing });
    }),
    setTemporalEaseAtKey: vi.fn((i: number, [left]: Ease[], [right]: Ease[] = [left]) => {
      Object.assign(states[i-1], { left, right });
    }),
  };
}
function fixture(...props: ReturnType<typeof property>[]) {
  class Comp {
    selectedLayers = props.map(p => ({ name: "Shape Layer 1", matchName: "ADBE Vector Layer",
      threeDLayer: false, locked: false, selectedProperties: [p] }));
  }
  const host = { project: { activeItem: new Comp() }, beginUndoGroup: vi.fn(), endUndoGroup: vi.fn() };
  vi.stubGlobal("app", host);
  vi.stubGlobal("CompItem", Comp);
  vi.stubGlobal("PropertyType", { PROPERTY: 1 });
  vi.stubGlobal("PropertyValueType", { OneD: 6417, TwoD: 6416, ThreeD: 6414, TwoD_SPATIAL: 6415, ThreeD_SPATIAL: 6413 });
  vi.stubGlobal("KeyframeInterpolationType", { LINEAR: 1, BEZIER: 2, HOLD: 3 });
  vi.stubGlobal("KeyframeEase", Ease);
  return host;
}
afterEach(() => { vi.unstubAllGlobals(); });

const quad = EASING_PRESETS.find(p => p.label === "Quad In-Out")!.bezier;
function position(total = 3, first = 1) {
  const p = property(true, undefined, total);
  p.selectedKeys = [first, first + 1];
  return p;
}
function expectNoWrites(p: ReturnType<typeof property>, host: ReturnType<typeof fixture>) {
  expect(p.setInterpolationTypeAtKey).not.toHaveBeenCalled();
  expect(p.setTemporalEaseAtKey).not.toHaveBeenCalled();
  expect(host.beginUndoGroup).not.toHaveBeenCalled();
  expect(host.endUndoGroup).not.toHaveBeenCalled();
}

it.each([[3,1],[3,2],[2,1]])("edits only the selected sides of %i Position keys starting at K%i", (total, first) => {
  const p = position(total, first);
  const host = fixture(p);
  p.states[1].right = new Ease(23, 61);
  const before = structuredClone(p.states);
  const path = () => p.values.map((value, k) => [p.keyTime(k+1), value, p.keyInSpatialTangent(k+1), p.keyOutSpatialTangent(k+1)]);
  const geometry = structuredClone(path());
  const read = inspectEasing();
  expectNoWrites(p, host);
  expect(read.diagnostics[0]).toContain("Selected keys = 2 of " + total);
  expect(read.diagnostics[0]).toContain("keyOutTemporalEase(2)");
  const plan = planEasing(read.targets, quad, "each");
  expect(plan.segments).toBe(1);
  expect(planEasing(read.targets, quad, "pass").segments).toBe(0);
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(2);
  const pair = plan.runs[0].segments[0].ease;
  expect(p.states[first-1]).toEqual({ ...before[first-1], outgoing: 2, right: pair.out });
  expect(p.states[first]).toEqual({ ...before[first], incoming: 2, left: pair.in });
  if (total === 3 && first === 1) {
    expect(p.states[1].right).toEqual(before[1].right);
    expect(p.states[2]).toEqual(before[2]);
  }
  if (first === 2) expect(p.states[0]).toEqual(before[0]);
  expect(p.selectedKeys).toEqual([first, first+1]);
  expect(path()).toEqual(geometry);
  expect(host.beginUndoGroup).toHaveBeenCalledTimes(1);
  expect(host.endUndoGroup).toHaveBeenCalledTimes(1);
});

it("accepts unused K1 input without mirroring over K2 output or writing K3", () => {
  const p = position();
  fixture(p);
  const before = structuredClone(p.states);
  p.keyInTemporalEase = i => i === 1 ? [] : [p.states[i-1].left];
  p.keyInSpatialTangent = i => i === 1 ? [] : [0,0];
  const read = inspectEasing();
  expect(read.diagnostics[0]).toContain("K1 in · keyInTemporalEase(1) · empty array (unused)");
  expect(planEasing(read.targets, quad, "each")).toMatchObject({ keys: 2, groups: 1, segments: 1 });
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(2);
  expect(p.setTemporalEaseAtKey.mock.calls.map(args => args[0])).toEqual([1,2]);
  expect(p.states[1].right).toEqual(before[1].right);
  expect(p.states[2]).toEqual(before[2]);
});

it("does not bridge a gap in Position", () => {
  const p = position(), host = fixture(p);
  p.selectedKeys = [1,3];
  const read = inspectEasing();
  expect(planEasing(read.targets, quad, "each").segments).toBe(0);
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(0);
  expectNoWrites(p, host);
});

it.each([
  ["keyValue", () => null, "returned null"],
  ["keyTime", () => NaN, "unexpected key time"],
  ["keyInInterpolationType", () => undefined, "returned undefined"],
  ["keyOutInterpolationType", () => 42, "unexpected interpolation"],
  ["keyTemporalContinuous", () => null, "returned null"],
  ["keyTemporalAutoBezier", () => { throw new Error("auto"); }, "call threw"],
  ["keyRoving", () => 0, "unexpected flag"],
  ["propertyGroup", () => undefined, "undefined"],
  ["propertyGroup", () => ({ get matchName() { throw new Error("name"); } }), "return read threw"],
  ["keyOutTemporalEase", () => [new Ease(5, 30), new Ease(6, 40)], "returned array[2]"],
  ["keyOutTemporalEase", () => [{ speed: 1, get influence() { throw new Error("influence"); } }], "return read threw"],
  ["propertyGroup", () => null, "null"],
  ["propertyGroup", () => ({}), "matchName"],
  ["propertyGroup", () => { throw new Error("group"); }, "call threw"],
  ["keyOutSpatialTangent", () => undefined, "undefined"],
  ["keyInSpatialTangent", () => null, "null"],
  ["keyOutSpatialTangent", () => [], "empty array"],
  ["keyInSpatialTangent", () => [0,NaN], "unexpected"],
  ["keyInSpatialTangent", () => { throw new Error("tangent"); }, "call threw"],
  ["keyOutTemporalEase", () => undefined, "undefined"],
  ["keyInTemporalEase", () => null, "null"],
  ["keyOutTemporalEase", () => [], "empty array"],
  ["keyInTemporalEase", () => [undefined], "[0] undefined"],
  ["keyOutTemporalEase", () => [null], "[0] null"],
  ["keyInTemporalEase", () => [{ speed: 1 }], "influence"],
  ["keyInTemporalEase", () => [{ get speed() { throw new Error("speed"); } }], "return read threw"],
  ["keyOutTemporalEase", () => { throw new Error("ease"); }, "call threw"],
] as const)("blocks unsafe %s reads (%s, %s)", (method, fail, detail) => {
  const p = position(), host = fixture(p);
  const original = p[method].bind(p);
  const index = method === "propertyGroup" ? 1 : 2;
  Object.assign(p, { [method]: (i: number) => i === index ? fail() : original(i) });
  const read = inspectEasing();
  expect(read.diagnostics[0]).toContain(method + "(" + index + ")");
  expect(read.diagnostics[0]).toContain(detail);
  expect(read.targets[0].refusal).toContain("Selection diagnostics");
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(0);
  expectNoWrites(p, host);
});

it.each([[undefined], [null], [[]]])("accepts absent unused ends only at the track boundaries (%s)", missing => {
  const p = position(2);
  fixture(p);
  const absent = missing as never;
  p.keyInSpatialTangent = i => i === 1 ? absent : [0,0];
  p.keyOutSpatialTangent = i => i === 2 ? absent : [0,0];
  p.keyInTemporalEase = i => i === 1 ? absent : [p.states[i-1].left];
  p.keyOutTemporalEase = i => i === 2 ? absent : [p.states[i-1].right];
  const read = inspectEasing();
  expect(read.diagnostics[0]).toContain("unused");
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(2);
});

it("keeps the whole command read-only if a required read fails on another property", () => {
  const a = property(), b = position(), host = fixture(a,b);
  b.keyOutTemporalEase = () => [];
  const read = inspectEasing();
  expect(planEasing(read.targets, quad, "each").segments).toBe(0);
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(0);
  expectNoWrites(a, host);
  expectNoWrites(b, host);
});

it("blocks all writes if K2 outgoing easing becomes unavailable during revalidation", () => {
  const p = position(), host = fixture(p), read = inspectEasing();
  p.keyOutTemporalEase = i => i === 2 ? [] : [p.states[i-1].right];
  expect(applyEasing(quad, "each", read.ticket).message).toContain("K2 outgoing");
  expectNoWrites(p, host);
});

it("rejects a changed exterior ease before writing", () => {
  const p = position(), host = fixture(p), read = inspectEasing();
  p.states[1].right.speed++;
  expect(applyEasing(quad, "each", read.ticket).message).toContain("Selection changed");
  expectNoWrites(p, host);
});

it("traces the original host getter failure once and blocks other targets", () => {
  const p = position(), other = property(), host = fixture(other, p);
  const getter = vi.fn(() => { throw {
    name: "TypeError", message: "undefined is not an object", line: 419,
    fileName: "C:\\private\\index.js", stack: "readPosition(secret)",
    toString() { throw new Error("secondary failure"); },
  }; });
  Object.defineProperty(p, "dimensionsSeparated", { get: getter });
  const read = inspectEasing();
  expect(read.diagnostics[1]).toContain("dimensionsSeparated · call threw TypeError: undefined is not an object · index.js · line 419 > readPosition");
  expect(read.diagnostics[1]).not.toMatch(/private|secret|secondary/);
  expect(planEasing(read.targets, quad, "each").segments).toBe(0);
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(0);
  expect(getter).toHaveBeenCalledTimes(1);
  expectNoWrites(p, host);
  expectNoWrites(other, host);
});

it("keeps the actual operation when exception metadata is unreadable", () => {
  const p = position(), host = fixture(p);
  p.isInterpolationTypeValid = () => { throw {
    name: "TypeError", message: "native call",
    get fileName() { throw new Error(); }, get stack() { throw new Error(); },
  }; };
  const read = inspectEasing();
  expect(read.diagnostics[0]).toContain("isInterpolationTypeValid(BEZIER) · call threw TypeError: native call");
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(0);
  expectNoWrites(p, host);
});

it("keeps the first read of the three-component pair including K3 roving", () => {
  const p = property(true, 0, 3);
  p.selectedKeys = [1,2];
  p.keyTime = vi.fn(i => (i - 1) * 2.002002002002);
  p.values = [[238.5,211.5,0],[1310.5,211.5,0],[1560,211.5,0]];
  const host = fixture(p);
  const read = inspectEasing();
  expect(p.keyTime).toHaveBeenCalledTimes(2);
  for (const name of ["keyRoving(3)", "keyValue(2)", "K1 out · keyOutInterpolationType(1)",
    "K2 in · keyInTemporalEase(2)", "keyTemporalContinuous(2)"]) {
    expect(read.diagnostics[0]).toContain(name + " · returned");
  }
  expect(planEasing(read.targets, quad, "each").segments).toBe(1);
  expectNoWrites(p, host);
});

it("restores mixed interpolation and independent flags after ease setter side effects", () => {
  const p = position(), host = fixture(p);
  const before = structuredClone(p.states);
  const auto = new Set<number>(), linked = new Set<number>();
  Object.assign(p, {
    keyTemporalAutoBezier: (i: number) => auto.has(i),
    keyTemporalContinuous: (i: number) => linked.has(i),
    setTemporalAutoBezierAtKey: (i: number, value: boolean) => { if (!value) auto.delete(i); },
    setTemporalContinuousAtKey: (i: number, value: boolean) => { if (!value) linked.delete(i); },
  });
  p.setTemporalEaseAtKey.mockImplementation((i, [left], [right] = [left]) => {
    Object.assign(p.states[i-1], { incoming: 2, outgoing: 2, left, right });
    auto.add(i);
    linked.add(i);
  });
  expect(applyEasing(quad, "each", inspectEasing().ticket).applied).toBe(2);
  expect(p.states[0]).toMatchObject({ incoming: 1, left: before[0].left, outgoing: 2 });
  expect(p.states[1]).toMatchObject({ incoming: 2, right: before[1].right, outgoing: 1 });
  expect(p.states[2]).toEqual(before[2]);
  expect(auto.size + linked.size).toBe(0);
  expect(host.beginUndoGroup).toHaveBeenCalledTimes(1);
  expect(host.endUndoGroup).toHaveBeenCalledTimes(1);
});

it("restores both selected Position keys after a failed write and verifies the exterior side", () => {
  const p = position(), host = fixture(p);
  const before = structuredClone(p.states);
  p.setTemporalEaseAtKey.mockImplementationOnce(() => {});
  expect(applyEasing(quad, "each", inspectEasing().ticket).message).toContain("Restored");
  expect(p.states).toEqual(before);
  expect(p.selectedKeys).toEqual([1,2]);
  expect(host.endUndoGroup).toHaveBeenCalledTimes(1);
});

it.each([undefined, 0, 19])("enables a 2D layer pair and preserves all Position components (Z = %s)", z => {
  const p = property(true, z);
  p.selectedKeys = [1,2];
  const host = fixture(p);
  const before = JSON.stringify(p.values);
  const read = inspectEasing();
  expect(read.targets[0].keys[1].value).toEqual(p.values[1]);
  expect(read.diagnostics[0]).toContain(z === undefined ? "TwoD_SPATIAL" : "ThreeD_SPATIAL");
  expect(read.diagnostics[0]).toContain("threeDLayer = false");
  expect(read.diagnostics[0]).toContain("ADBE Transform Group");
  expect(read.diagnostics[0]).toContain(z === undefined ? "2 components" : "3 components");
  expect(read.diagnostics[0]).toContain("LINEAR/LINEAR");
  expect(read.diagnostics[0]).toContain("roving = false");
  expect(p.setTemporalEaseAtKey).not.toHaveBeenCalled();
  expect(planEasing(read.targets, curve, "each").segments).toBe(1);
  expect(planEasing(read.targets, curve, "pass").segments).toBe(0);
  expect(applyEasing(curve, "each", read.ticket).applied).toBe(2);
  expect(JSON.stringify(p.values)).toBe(before);
  expect(host.endUndoGroup).toHaveBeenCalledTimes(1);
});

it("uses the actual numeric component count independently of the spatial enum", () => {
  const p = property(true, 4);
  p.propertyValueType = 6415;
  p.keyInSpatialTangent = p.keyOutSpatialTangent = () => [0,0];
  fixture(p);
  expect(applyEasing(curve, "pass", inspectEasing().ticket).applied).toBe(3);
  expect(p.values[1]).toEqual([2,0,4]);
});

it.each(["3D layer", "Shape group", "changes in Z", "linear spatial tangents", "Combined Position",
  "own Transform group", "spatial value type"])("refuses %s without an undo group", reason => {
  const p = property(true, 6);
  const host = fixture(p);
  if (reason === "3D layer") host.project.activeItem.selectedLayers[0].threeDLayer = true;
  if (reason === "Shape group") {
    p.matchName = "ADBE Vector Position";
    p.isSpatial = p.isSeparationLeader = false;
    p.propertyValueType = 6416;
    p.values = [[0,0],[1,2],[2,3],[4,5]];
    p.groups.splice(0,1,{ name: "Transform", matchName: "ADBE Vector Transform Group" },
      { name: "Rectangle 1", matchName: "ADBE Vector Group" },
      { name: "Contents", matchName: "ADBE Root Vectors Group" });
  }
  if (reason === "changes in Z") p.values[1] = [2,0,8];
  if (reason === "linear spatial tangents") p.keyOutSpatialTangent = () => [0,0,1];
  if (reason === "Combined Position") p.dimensionsSeparated = true;
  if (reason === "own Transform group") p.groups[0].matchName = "ADBE Effect Parade";
  if (reason === "spatial value type") p.isSpatial = false;
  const read = inspectEasing();
  if (reason === "Shape group") expect(read.diagnostics[0]).toContain("ADBE Vector Group");
  const result = applyEasing(curve, "each", read.ticket);
  expect(result.message).toContain(reason);
  expect(result.message).not.toContain("Error:");
  expect(result.applied).toBe(0);
  expect(host.beginUndoGroup).not.toHaveBeenCalled();
  expect(p.setInterpolationTypeAtKey).not.toHaveBeenCalled();
});

it("detects a changed constant Z even though XY and indices still match", () => {
  const p = property(true, 7);
  const host = fixture(p);
  const read = inspectEasing();
  for (const value of p.values) if (typeof value !== "number") value[2]++;
  expect(applyEasing(curve, "pass", read.ticket).message).toContain("Selection changed");
  expect(host.beginUndoGroup).not.toHaveBeenCalled();
});

it("leaves the opposite HOLD side intact and consumes the ticket", () => {
  const p = property();
  p.selectedKeys = [2,3];
  p.states[1].incoming = 3;
  const host = fixture(p);
  const read = inspectEasing();
  expect(applyEasing(curve, "each", read.ticket).applied).toBe(2);
  expect(p.states[1].incoming).toBe(3);
  expect(applyEasing(curve, "each", read.ticket).applied).toBe(0);
  expect(host.beginUndoGroup).toHaveBeenCalledTimes(1);
});
it("preserves path and time through spatial pass-through and stops at K3", () => {
  const p = property(true);
  p.selectedKeys.push(4);
  fixture(p);
  const before = inspectEasing();
  expect(applyEasing(curve, "pass", before.ticket).applied).toBe(4);
  expect(p.states[1].left.speed).toBeGreaterThan(0);
  expect(p.states[1].left.speed).toEqual(p.states[1].right.speed);
  expect(p.states[2].left.speed).toBe(0);
  expect(p.states[2].right.speed).toBe(0);
  expect(inspectEasing().targets).toEqual(before.targets);
});
it("rolls back a silent setter failure after final readback", () => {
  const p = property();
  fixture(p);
  const before = JSON.stringify(p.states);
  p.setTemporalEaseAtKey.mockImplementationOnce(() => {});
  const result = applyEasing(curve, "pass", inspectEasing().ticket);
  expect(result.message).toContain("Restored");
  expect(JSON.stringify(p.states)).toBe(before);
});

it("inspects without writes, edits multiple layers once and preserves exterior sides on reapply", () => {
  const a = property(), b = property(true), c = property();
  c.selectedKeys = [1,3,4];
  const host = fixture(a,b);
  host.project.activeItem.selectedLayers[0].selectedProperties.push(c);
  const read = inspectEasing();
  expect(read.targets).toHaveLength(3);
  expect(host.beginUndoGroup).not.toHaveBeenCalled();
  expect(a.setInterpolationTypeAtKey).not.toHaveBeenCalled();
  expect(applyEasing(curve,"each",read.ticket).applied).toBe(8);
  expect(host.beginUndoGroup).toHaveBeenCalledTimes(1);
  expect(host.endUndoGroup).toHaveBeenCalledTimes(1);
  expect(c.states[0].outgoing).toBe(1);
  expect(c.states[2].left).toEqual(new Ease(7,20));
  expect(b.states[2].right).toEqual(new Ease(6,40));
  expect(b.values).toEqual([[0,0],[2,0],[7,0],[7,5]]);
  const saved = JSON.stringify([a.states,b.states,c.states]);
  expect(applyEasing(curve,"each",inspectEasing().ticket).applied).toBe(8);
  expect(JSON.stringify([a.states,b.states,c.states])).toBe(saved);
});
it.each(["keys","property","value","composition"])("rejects changed %s even with matching names", change => {
  const a = property(), host = fixture(a), read = inspectEasing();
  if (change === "keys") a.selectedKeys = [2,3,4];
  if (change === "property") host.project.activeItem.selectedLayers[0].selectedProperties = [property()];
  if (change === "value") a.values[1] = 100;
  if (change === "composition") host.project.activeItem = fixture(a).project.activeItem;
  expect(applyEasing(curve,"each",read.ticket).message).toContain("Selection changed");
  expect(host.beginUndoGroup).not.toHaveBeenCalled();
});
it.each(["roving","curve","expression","hold","invalid","linked","read","empty","auto"])("refuses %s before mutation", reason => {
  const p = property(true), host = fixture(p);
  if (reason === "roving") p.keyRoving = () => true;
  if (reason === "curve") p.keyInSpatialTangent = () => [1,0];
  if (reason === "expression") p.expression = "value";
  if (reason === "hold") p.states[0].outgoing = 3;
  if (reason === "invalid") p.keyTime = () => NaN;
  if (reason === "linked") p.keyTemporalContinuous = () => true;
  if (reason === "auto") p.keyTemporalAutoBezier = () => true;
  if (reason === "read") p.keyValue = () => { throw new Error("Unreadable"); };
  if (reason === "empty") p.selectedKeys = [];
  expect(applyEasing(curve, "pass", inspectEasing().ticket).applied).toBe(0);
  expect(host.beginUndoGroup).not.toHaveBeenCalled();
});
it.each([true,false])("recovers across properties or warns when recovery fails (%s)", fails => {
  const a = property(), b = property(), host = fixture(a,b);
  const before = JSON.stringify([a.states,b.states]);
  b.setTemporalEaseAtKey.mockImplementationOnce(() => {
    b.states[0].right = new Ease(50,99);
    throw new Error("Failed after write");
  });
  if (fails) b.setTemporalEaseAtKey.mockImplementationOnce(() => { throw new Error("Recovery failed"); });
  const result = applyEasing(curve, "pass", inspectEasing().ticket);
  expect(result.applied).toBe(0);
  expect(result.message).toContain(fails ? "Use Undo" : "Restored");
  if (!fails) expect(JSON.stringify([a.states,b.states])).toBe(before);
  expect(host.endUndoGroup).toHaveBeenCalledTimes(1);
});


// Return fresh native-like wrappers on every read while retaining one backing
// animation. Reference inequality must not invalidate the same logical target.
function wrappedFixture() {
  const p = property(true, 0, 3);
  p.selectedKeys = [1,2];
  const host = fixture(p);
  const ids = { comp: 101, layer: 202, property: 2, group: 6, generation: 0 };
  class WrappedComp {
    id = ids.comp;
    get selectedLayers() {
      const generation = ids.generation;
      const view = Object.assign({}, p, {
        propertyIndex: ids.property,
        propertyGroup: (_up: number) => {
          if (generation !== ids.generation) throw new Error("Object is Invalid");
          return { propertyIndex: ids.group, matchName: "ADBE Transform Group" };
        },
      });
      return [{ id: ids.layer, name: "Shape Layer 1", matchName: "ADBE Vector Layer",
        threeDLayer: false, locked: false, selectedProperties: [view] }];
    }
  }
  vi.stubGlobal("CompItem", WrappedComp);
  Object.defineProperty(host.project, "activeItem", { get: () => new WrappedComp() });
  return { p, host, ids };
}

it("accepts fresh wrappers with stable target IDs and preserves exterior sides and K3", () => {
  const { p, host } = wrappedFixture();
  const before = structuredClone(p.states);
  const read = inspectEasing();
  expectNoWrites(p, host);
  expect(planEasing(read.targets, quad, "each").segments).toBe(1);
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(2);
  expect(p.states[0].left).toEqual(before[0].left);
  expect(p.states[1].right).toEqual(before[1].right);
  expect(p.states[2]).toEqual(before[2]);
  expect(host.beginUndoGroup).toHaveBeenCalledTimes(1);
  expect(host.endUndoGroup).toHaveBeenCalledTimes(1);
  expect(p.selectedKeys).toEqual([1,2]);
  expect(applyEasing(quad, "each", read.ticket).applied).toBe(0);
});

it.each(["composition", "layer", "path", "keys", "value", "exterior", "removed target"])(
  "rejects changed %s with fresh wrappers before any write", change => {
    const { p, host, ids } = wrappedFixture();
    const read = inspectEasing();
    if (change === "composition") ids.comp++;
    if (change === "layer") ids.layer++;
    if (change === "path") ids.property++;
    if (change === "keys") p.selectedKeys = [2,3];
    if (change === "value") p.values[0] = [1,0,0];
    if (change === "exterior") p.states[1].right.speed++;
    if (change === "removed target") ids.generation++;
    const result = applyEasing(quad, "each", read.ticket);
    expect(result.applied).toBe(0);
    expect(result.message).toMatch(/Selection changed|Object is Invalid/);
    expectNoWrites(p, host);
  },
);

it("reports a superseded inspection ticket and performs no writes", () => {
  const { p, host } = wrappedFixture();
  const old = inspectEasing();
  inspectEasing();
  expect(applyEasing(quad, "each", old.ticket).message).toContain("inspection ticket superseded");
  expectNoWrites(p, host);
});
