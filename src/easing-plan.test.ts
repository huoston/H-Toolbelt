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
function property(spatial = false) {
  const values = spatial ? [[0,0],[2,0],[7,0],[7,5]] : [0,2,7,5];
  const states = values.map(() => ({ incoming: 1, outgoing: 1, left: new Ease(7,20), right: new Ease(6,40) }));
  return {
    name: "Track", propertyType: 1, propertyValueType: spatial ? 2 : 1,
    matchName: "ADBE Position", canVaryOverTime: true, expression: "", numKeys: 4,
    selectedKeys: [1,2,3], states, values, isInterpolationTypeValid: () => true,
    keyTemporalAutoBezier: () => false, keyTemporalContinuous: () => false,
    keyRoving: () => false, keyInSpatialTangent: () => [0,0], keyOutSpatialTangent: () => [0,0],
    keyValue: (i: number) => values[i-1], keyTime: (i: number) => i*i,
    keyInInterpolationType: (i: number) => states[i-1].incoming,
    keyOutInterpolationType: (i: number) => states[i-1].outgoing,
    keyInTemporalEase: (i: number) => [states[i-1].left],
    keyOutTemporalEase: (i: number) => [states[i-1].right],
    setInterpolationTypeAtKey: vi.fn((i: number, incoming: number, outgoing: number) => {
      Object.assign(states[i-1], { incoming, outgoing });
    }),
    setTemporalEaseAtKey: vi.fn((i: number, [left]: Ease[], [right]: Ease[]) => {
      Object.assign(states[i-1], { left, right });
    }),
  };
}
function fixture(...props: ReturnType<typeof property>[]) {
  class Comp {
    selectedLayers = props.map(p => ({ name: "A", locked: false, selectedProperties: [p] }));
  }
  const host = { project: { activeItem: new Comp() }, beginUndoGroup: vi.fn(), endUndoGroup: vi.fn() };
  vi.stubGlobal("app", host);
  vi.stubGlobal("CompItem", Comp);
  vi.stubGlobal("PropertyType", { PROPERTY: 1 });
  vi.stubGlobal("PropertyValueType", { OneD: 1, TwoD_SPATIAL: 2 });
  vi.stubGlobal("KeyframeInterpolationType", { LINEAR: 1, BEZIER: 2, HOLD: 3 });
  vi.stubGlobal("KeyframeEase", Ease);
  return host;
}
afterEach(() => { vi.unstubAllGlobals(); });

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
