/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { afterEach, expect, it, vi } from "vitest";
import { applyTiming } from "./jsx/aeft/timing";
import { exerciseTiming, layer, timingFixture, track } from "../scripts/timing-fixture.mjs";

function install(globals: Record<string, unknown>) {
  for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value);
}
function select(...rows: any[]) {
  const fixture = timingFixture(...rows);
  install(fixture.globals);
  return fixture;
}
afterEach(() => vi.unstubAllGlobals());

it("exercises the same transactions as the generated host", () => exerciseTiming(applyTiming, install));

it.each(["fps","snap","hold","retime","reverse"] as const)("refuses empty %s selection", op => {
  const { events } = select();
  expect(applyTiming(op,12).message).toMatch(/Select/);
  expect(events).toEqual([]);
});

it.each([NaN, Infinity, -1, 0])("rejects invalid amount %s", n => {
  const { events } = select(layer(1,track()));
  for (const op of ["fps","retime"] as const) expect(applyTiming(op,n).message).toContain("positive");
  expect(events).toEqual([]);
});

it("skips a bare property and a locked layer without touching their keys", () => {
  const p = track([[1,4,false]]);
  const locked = layer(2,track());
  locked.locked = true;
  const { events } = select(layer(1,p), locked);
  expect(applyTiming("hold",0).message).toMatch(/individual.*Locked/);
  expect(events).toEqual([]);
});

it.each([[6419,"custom"],[6423,"Shape"],[6424,"Text"],[6420,"Marker"],[6418,"Unsupported"]] as const)(
  "refuses enum %i", (type, why) => {
    const { events } = select(layer(1,track(undefined,type)));
    expect(applyTiming("snap",0).message).toContain(why);
    expect(events).toEqual([]);
  });

it.each([
  [{ expression: "// H-Toolbelt Composer", expressionEnabled: true }, "Expression"],
  [{ expression: " ", expressionEnabled: false }, "Expression"],
  [{ matchName: "ADBE Time Remapping" }, "Time Remap"],
  [{ keyTemporalContinuous: () => true }, "linked"],
  [{ keyTemporalAutoBezier: () => true }, "Automatic"],
  [{ keyLabel: () => undefined }, "label"],
  [{ setLabelAtKey: undefined }, "label"],
  [{ keyOutTemporalEase: () => [] }, "ease"],
  [{ keyTime: () => { throw Error("read failed"); } }, "read failed"],
  [{ setValueAtKey: undefined }, "metadata"],
  [{ isInterpolationTypeValid: () => false }, "unavailable"],
] as const)("protects unsupported state %o", (patch, why) => {
  const p = Object.assign(track(), patch);
  const { events } = select(layer(1,p));
  expect(applyTiming("hold",0).message).toContain(why);
  expect(events).toEqual([]);
});

it.each([
  [{ keyRoving: () => true }, "Roving"],
  [{ keyInSpatialTangent: () => [1,0,0] }, "Curved"],
  [{ keySpatialAutoBezier: () => true }, "Automatic"],
] as const)("protects unsupported Position %o", (patch, why) => {
  const p = Object.assign(track([[1,[1,2,0]],[2,[3,4,0]]],6413),patch);
  expect(select(layer(1,p)).events).toEqual([]);
  expect(applyTiming("reverse",0).message).toContain(why);
});

it.each(["selection","path","layer","time"] as const)("rejects a changed %s before write", change => {
  const p = track(), row = layer(1,p);
  const { globals, events } = select(row);
  let reads = 0;
  Object.defineProperty(globals.app.project, "activeItem", { get() {
    if (++reads === 2) {
      if (change === "selection") p.keys[0].selected = false;
      if (change === "path") p.propertyIndex++;
      if (change === "layer") row.id++;
      if (change === "time") p.keys[0].time = .5;
    }
    return new globals.CompItem();
  } });
  expect(applyTiming("hold",0).message).toMatch(/changed/);
  expect(events).toEqual([]);
});

it.each([6417,6416,6414,6413])("samples asymmetric Bezier segments for enum %i", type => {
  const vector = (n: number) => {
    if (type === 6417) return n;
    if (type === 6416) return [n,-n];
    return [n,-n,0];
  };
  const p = track([[1,vector(1)],[2,vector(50)],[4,vector(8)]],type);
  for (const k of p.keys) {
    k.left = k.right = 6613;
    k.incoming.forEach((e: any,i: number) => e.speed = i === 1 ? -7 : 3);
    k.outgoing.forEach((e: any,i: number) => e.speed = i === 1 ? 2 : 13);
  }
  select(layer(1,p));
  const times = [1.12,1.87,2.37,3.86];
  const values = times.map(t => p.valueAtTime(t));
  expect(applyTiming("reverse",0).applied).toBe(1);
  expect(p.keys[0].outgoing[0].speed).toBe(type === 6413 ? 3 : -3);
  expect(applyTiming("retime",50).applied).toBe(1);
  expect(p.keys[0].incoming[0].speed).toBe(3);
  expect(p.keys[2].outgoing[0].speed).toBe(13);
  times.forEach((t,i) => {
    const actual = [p.valueAtTime(1+(4-t)/2)].flat();
    [values[i]].flat().forEach((v,d) => expect(actual[d]).toBeCloseTo(v,6));
  });
});

it("restores a corrupted readback and stops after unverified recovery", () => {
  const a = track(), b = track();
  const { events } = select(layer(1,a),layer(2,b));
  const before = structuredClone(a.keys);
  const set = a.setInterpolationTypeAtKey;
  a.setInterpolationTypeAtKey = (i: number,l: number,r: number) => set(i,r === 6614 ? 6613 : l,r);
  expect(applyTiming("hold",0)).toMatchObject({ applied: 1, skipped: 1, message: expect.stringContaining("Restored") });
  expect(a.keys).toEqual(before);
  a.setInterpolationTypeAtKey = () => { throw Error("failure"); };
  for (const k of b.keys) k.right = 6612;
  const saved = structuredClone(b.keys);
  expect(applyTiming("snap",0).unchanged).toBe(2);
  expect(applyTiming("reverse",0)).toMatchObject({
    applied: 0, skipped: 2, message: expect.stringContaining("Use one Undo"),
  });
  expect(b.keys).toEqual(saved);
  expect(events).toEqual(["begin","end","begin","end"]);
});

it("preserves the incoming Bezier side when applying outgoing Hold", () => {
  const p = track([[1,1],[2,4,false]]);
  p.keys[0].left = 6613;
  p.keys[0].incoming[0].speed = 17;
  const expected = structuredClone(p.keys);
  expected[0].right = 6614;
  select(layer(1,p));
  expect(applyTiming("hold",0).applied).toBe(1);
  expect(p.keys).toEqual(expected);
});

it("refuses unavailable, out-of-range and ambiguous effects", () => {
  const r = layer(1);
  const { events, globals } = select(r);
  const effectInfo = globals.app.effects.pop();
  expect(applyTiming("fps",12).message).toContain("unavailable");
  globals.app.effects.push(effectInfo);
  r.available = false;
  expect(applyTiming("fps",12).message).toContain("unavailable");
  r.available = true;
  expect(applyTiming("fps",23.976).applied).toBe(1);
  expect(applyTiming("fps",100).message).toContain("within");
  const effect = r.items[1];
  effect.enabled = false;
  expect(applyTiming("fps",12).message).toContain("disabled");
  effect.enabled = true;
  effect.param.numKeys = 1;
  expect(applyTiming("fps",12).message).toContain("Animated");
  effect.param.numKeys = 0;
  effect.param.expression = "value";
  expect(applyTiming("fps",12).message).toContain("expression");
  r.items.push(effect);
  expect(applyTiming("fps",12).message).toContain("Multiple");
  expect(effect.param.value).toBe(23.976);
  expect(events).toEqual(["begin","end"]);
});

it("restores updates and removes only an invalid new effect", () => {
  const r = layer(1), s = layer(2);
  select(r);
  applyTiming("fps",12);
  r.items[1].param.setValue = function(v: number) { this.value = v === 8 ? 9 : v; };
  s.newParameter = { matchName: "unexpected" };
  select(r,s);
  expect(applyTiming("fps",8)).toMatchObject({ applied: 0, skipped: 2, message: expect.stringMatching(/Restored.*Restored/) });
  expect(r.items[1].param.value).toBe(12);
  expect(s.items.map((e:any) => e.name)).toEqual(["Original"]);
});

it("checks a sampled readback after a successful metadata write", () => {
  const p = track();
  const initial = structuredClone(p.keys);
  const sample = p.valueAtTime;
  p.valueAtTime = (t: number) => p.keys[0].value === 100 ? -1000 : sample(t);
  select(layer(1,p));
  expect(applyTiming("reverse",0).message).toMatch(/Restored.*Sampled motion/);
  expect(p.keys).toEqual(initial);
});

it("holds two selected properties on one layer and leaves a third unselected", () => {
  const a = track(), b = track(), c = track();
  b.propertyIndex = 2;
  const row = layer(1,a,b);
  const other = layer(2,c);
  const { events } = select(row);
  expect(applyTiming("hold",0).applied).toBe(2);
  expect(other.selectedProperties[0].keys[0].right).toBe(6612);
  expect(events).toEqual(["begin","end"]);
});

it("skips 100% and on-grid keys at fractional FPS regardless of display offset", () => {
  const frame = 1001/24000;
  const p = track([[10*frame,0],[14*frame,10]]);
  const { events,comp } = select(layer(1,p));
  comp.frameDuration = frame;
  expect(applyTiming("retime",100).unchanged).toBe(1);
  expect(applyTiming("snap",0).unchanged).toBe(1);
  expect(events).toEqual([]);
  p.keys[0].time = 10.6*frame;
  expect(applyTiming("snap",0).applied).toBe(1);
  expect(p.keys[0].time/frame).toBeCloseTo(11,10);
});

it("stops after an unverified Frame Rate restoration", () => {
  const a = layer(1), b = layer(2);
  const { events } = select(a,b);
  applyTiming("fps",12);
  a.items[1].param.setValue = function() { this.value = 1; };
  expect(applyTiming("fps",8)).toMatchObject({
    applied: 0, skipped: 2, message: expect.stringContaining("Use one Undo"),
  });
  expect(b.items[1].param.value).toBe(12);
  expect(events).toEqual(["begin","end","begin","end"]);
});
