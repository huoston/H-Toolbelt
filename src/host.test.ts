/**
 * H-Toolbelt — controlled failures at the After Effects property boundary.
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-13
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { afterEach, expect, it, vi } from "vitest";
import { applyExpression, applyPenner, clearExpressions, inspectComposer, removeDynamics, removePenner } from "./jsx/aeft/expressions";
import v1 from "./shared/composer-v1.json";
import { buildLoopExpression } from "./shared/loop";
import { buildExpression, EXPRESSION_DEFAULTS } from "./shared/expressions";
import { classify } from "./shared/expression-composer";
import { applyLoop, removeLoop } from "./jsx/aeft/loop";
import { setAnchorPoint, setLayerAnchor, setShapeGroupAnchor } from "./jsx/aeft/anchor";
import { anchorFixture } from "../scripts/anchor-fixture.mjs";
import { fixture } from "../scripts/align-fixture.mjs";

const types = { OneD: 6417, TwoD: 6416, ThreeD: 6414, TwoD_SPATIAL: 6415, ThreeD_SPATIAL: 6413 };

class Comp {
  time = 0;
  frameDuration = 1 / 30;
  constructor(public selectedLayers: unknown[]) {}
}

function select(layers: unknown[]) {
  const beginUndoGroup = vi.fn();
  const endUndoGroup = vi.fn();
  vi.stubGlobal("CompItem", Comp);
  vi.stubGlobal("PropertyType", { PROPERTY: 1 });
  vi.stubGlobal("PropertyValueType", types);
  vi.stubGlobal("KeyframeInterpolationType", { LINEAR: 6612, BEZIER: 6613, HOLD: 6614 });
  vi.stubGlobal("app", { project: { activeItem: new Comp(layers) }, beginUndoGroup, endUndoGroup });
  return (groups = 1) => {
    expect(beginUndoGroup).toHaveBeenCalledTimes(groups);
    expect(endUndoGroup).toHaveBeenCalledTimes(groups);
  };
}
afterEach(() => { vi.unstubAllGlobals(); });

function property(name: string, text = "", fault = "") {
  return {
    name, matchName: "ADBE " + name, text, reads: 0, writes: 0, expressionEnabled: !!text,
    canSetExpression: true, numKeys: 2, propertyType: 1, propertyValueType: types.OneD,
    keyTime: (i: number) => i, valueAtTime: (t: number, _pre: boolean): unknown => t * 10,
    keyValue(i: number): unknown { return this.valueAtTime(this.keyTime(i), true); },
    keyOutInterpolationType: (_i: number) => 6613, keyInInterpolationType: (_i: number) => 6613,
    get expression() {
      this.reads++;
      if (fault === "read") throw new Error("unreadable");
      return this.text;
    },
    set expression(value: string) {
      this.writes++;
      if (fault === "stuck" && this.writes > 1) throw new Error("cannot restore");
      this.text = value;
      this.expressionEnabled = !!value && fault !== "disabled";
      if ((fault === "write" || fault === "stuck") && this.writes === 1) throw new Error("after mutation");
    },
    get expressionError() { return fault === "invalid" && this.text ? "bad expression" : ""; },
  };
}

for (const [name, run] of [
  ["Dynamics", () => applyExpression("bounce", 0.05, 2, 8)],
  ["Loop", () => applyLoop("cycle", "out", 0)],
  ["Penner", () => applyPenner("back-out")],
] as const) {
  it(name + " refuses unreadable and external expressions", () => {
    const bad = property("Opacity", "value + 1", "read");
    const external = property("Scale", "value * 2");
    const done = select([{ name: "Test", locked: false, selectedProperties: [bad, external] }]);
    const result = run();
    expect(bad.reads).toBeGreaterThan(0);
    expect([bad.writes, external.writes, result.applied]).toEqual([0, 0, 0]);
    expect(result.message).toMatch(/read.*Opacity/i);
    done(0);
  });
  it.each(["write", "invalid", "disabled"])(name + " recovers %s and stops the batch", (fault) => {
    const bad = property("Rotation", "", fault);
    const good = property("Opacity");
    const done = select([{ name: "Test", locked: false, selectedProperties: [bad, good] }]);
    const result = run();
    expect(bad.writes).toBeGreaterThan(0);
    expect(bad.text).toBe("");
    expect(good.writes).toBe(0);
    expect(result.applied).toBe(0);
    expect(result.message).toContain("Rotation");
    done();
  });
}

it("reports every failed property and calls for Undo when restoration fails", () => {
  const list = ["A", "B", "C", "Last"].map(name => property(name, "", name === "Last" ? "stuck" : ""));
  for (const p of list.slice(0, 3)) {
    Object.defineProperty(p, "expression", {
      get: () => p.text,
      set(value: string) {
        if (!value) throw new Error("cannot restore");
        p.text = value;
        p.expressionEnabled = true;
      },
    });
  }
  const done = select([{ name: "Test", locked: false, selectedProperties: list }]);
  const result = applyLoop("cycle", "out", 0);
  expect(list[3].writes).toBe(2);
  expect(result.message).toMatch(/partial.*Undo.*Last.*C.*B.*A/);
  expect(result.applied).toBe(0);
  done();
});

it("Clear restores disabled external text and identifies failures", () => {
  const bad = property("Scale", "value * 3", "write");
  bad.expressionEnabled = false;
  const hidden = property("Opacity", "value", "read");
  const good = property("Rotation", "value + 1");
  const done = select([{ name: "Test", locked: false, selectedProperties: [bad, hidden, good] }]);
  const result = clearExpressions();
  expect(bad.writes).toBeGreaterThan(0);
  expect([bad.text, bad.expressionEnabled, hidden.writes, good.text]).toEqual(["value * 3", false, 0, ""]);
  expect(result.applied).toBe(1);
  expect(result.message).toContain("Scale");
  expect(result.message).toContain("Opacity");
  done();
});

function layer(name: string, count: number, fail: boolean, stuck = false) {
  const anchor = { value: [0, 0], setValue(v: number[]) { this.value = v; } };
  const points = [[1, 2], [3, 4]];
  const position = {
    numKeys: count, writes: 0, keyTime: (i: number) => i,
    keyValue: (i: number) => points[i - 1], valueAtTime: () => points[0],
    setValueAtTime(i: number, v: number[]) {
      this.writes++;
      if (stuck && this.writes > Math.max(1, count)) throw new Error("restore failed");
      points[i - 1] = v;
      if (fail && this.writes === Math.max(1, count)) throw new Error("write failed");
    },
    setValue(v: number[]) { this.setValueAtTime(1, v); },
  };
  return {
    name, anchor, points, position, matchName: "ADBE AV Layer",
    sourceRectAtTime: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    property: () => ({
      property: (id: string) => id === "ADBE Anchor Point" ? anchor : id === "ADBE Position" ? position : null,
    }),
  };
}

it("moves each selected layer around its own pivot in one Undo group per click", () => {
  const { globals, rows, events } = anchorFixture();
  for (const [key, value] of Object.entries(globals)) vi.stubGlobal(key, value);
  const [rotated, wide, moving, untouched] = rows;
  const keys = [
    { time: 0, value: [10, 30], ease: 40 },
    { time: 0.25, value: [-5, 50], ease: 80 },
    { time: 2, value: [90, 20], ease: 60 },
  ];
  Object.assign(moving.position, {
    numKeys: keys.length, keyTime: (i: number) => keys[i - 1].time,
    keyValue: (i: number) => keys[i - 1].value,
    setValueAtTime(time: number, value: number[]) {
      events.push("write key");
      keys.find(k => k.time === time)!.value = value;
    },
  });
  expect(setAnchorPoint("bottom-center")).toEqual({ applied: 3, message: "Applied to 3 layer(s)" });
  expect(rotated.anchor.value).toEqual([40, 30]);
  // At 90 degrees and 200% by 50%, the original source origin still maps to [100, 200].
  expect(rotated.position.value[0] + rotated.anchor.value[1] / 2).toBeCloseTo(100);
  expect(rotated.position.value[1] - rotated.anchor.value[0] * 2).toBeCloseTo(200);
  expect([wide.anchor.value, wide.position.value]).toEqual([[90, 55], [190, 255]]);
  expect(moving.anchor.value).toEqual([20, 25]);
  expect(keys).toEqual([
    { time: 0, value: [30, 55], ease: 40 },
    { time: 0.25, value: [15, 75], ease: 80 },
    { time: 2, value: [110, 45], ease: 60 },
  ]);
  const batch = ["begin", "write ADBE Anchor Point", "write ADBE Position",
    "write ADBE Anchor Point", "write ADBE Position", "write ADBE Anchor Point",
    "write key", "write key", "write key", "end"];
  expect(setAnchorPoint("top-left").applied).toBe(3);
  expect(events.filter((e: string) => !e.startsWith("read"))).toEqual([...batch, ...batch]);
  expect([untouched.anchor.value, untouched.position.value]).toEqual([[0, 0], [100, 200]]);
});

it("reports partial edits and already satisfied pivots without writing unsupported targets", () => {
  const { comp, rows } = anchorFixture();
  const [blocked, good] = rows;
  blocked.position.expressionEnabled = true;
  const done = select(comp.selectedLayers.slice(0, 2));
  const reason = "Expression on position: skipped (Rotated) [ADBE AV Layer]";
  expect(setAnchorPoint("center")).toEqual({ applied: 1, message: "Applied to 1 layer(s); skipped 1: " + reason });
  expect([blocked.anchor.value, blocked.position.value]).toEqual([[0, 0], [100, 200]]);
  expect(good.anchor.value).toEqual([90, 25]);
  done();
  const again = select([good]);
  expect(setAnchorPoint("center")).toEqual({
    applied: 0, message: "Skipped 1 layer(s): Anchor already at this point: skipped (Wide) [ADBE AV Layer]",
  });
  again();
});

it("dispatches selected groups without moving their owner, even after a refusal", () => {
  const f = fixture();
  const done = select([f.owner]);
  expect(setAnchorPoint("center").message).toContain("Skipped 3 shape group(s): No reliable bounding box");
  f.owner.selectedProperties.length = 1;
  f.root.items.length = 1;
  expect(setAnchorPoint("center")).toEqual({ applied: 1, message: "Applied to 1 shape group(s)" });
  expect(f.positions[0].value).toEqual([90, 75]);
  expect(f.layerPosition.value).toEqual([0, 0]);
  expect(f.transform.property("ADBE Anchor Point").value).toEqual([0, 0]);
  done(2);
});

it.each([0, 2])("restores anchor and position after a failed edit with %i keys", (count) => {
  const bad = layer("Failed layer", count, true);
  const good = layer("Other", 2, false);
  const done = select([bad, good]);
  const result = setLayerAnchor("center");
  expect(bad.position.writes).toBeGreaterThan(0);
  expect(bad.anchor.value).toEqual([0, 0]);
  expect(bad.points).toEqual([[1, 2], [3, 4]]);
  expect(good.points).toEqual([[51, 52], [53, 54]]);
  expect(result.applied).toBe(1);
  expect(result.message).toContain("Failed layer");
  done();
});

it("calls for Undo if position recovery fails even after a different refusal", () => {
  const stuck = layer("Stuck", 2, true, true);
  const done = select([{ matchName: "ADBE Camera Layer", name: "Camera" }, stuck]);
  const result = setLayerAnchor("center");
  expect(stuck.position.writes).toBeGreaterThan(2);
  expect(result.applied).toBe(0);
  expect(result.message).toContain("Stuck");
  expect(result.message).toMatch(/partial.*undo/i);
  done();
});

it("recovers the same two writes on a single selected shape group", () => {
  const item = layer("Shape", 0, true);
  const group = {
    name: "Path group", matchName: "ADBE Vector Group",
    property: () => ({
      property: (id: string) => id === "ADBE Vector Anchor" ? item.anchor :
        id === "ADBE Vector Position" ? { ...item.position, value: item.points[0] } : null,
    }),
  };
  const done = select([{
    ...item, matchName: "ADBE Vector Layer", selectedProperties: [group],
    property: () => ({ numProperties: 1, property: () => group }),
  }]);
  const result = setShapeGroupAnchor("center");
  expect(result.applied).toBe(0);
  expect(result.message).toContain("write failed");
  expect(item.anchor.value).toEqual([0, 0]);
  expect(item.points[0]).toEqual([1, 2]);
  done();
});

function selectProps(...props: ReturnType<typeof property>[]) {
  return select([{ name: "Ball", locked: false, selectedProperties: props }]);
}

const bounce = () => applyExpression("bounce", .1, 2.5, 6);
const cycle = () => applyLoop("cycle", "out", 1);

it("composes the four-key Rotation in either order despite the stationary first interval", () => {
  const times = [0, 3, 4, 6];
  const values = [0, 0, 90, 120];
  const p = property("Rotation");
  p.matchName = "ADBE Rotate Z";
  p.numKeys = times.length;
  p.keyTime = i => times[i - 1];
  p.valueAtTime = t => {
    if (t <= 0) return values[0];
    for (let i = 1; i < times.length; i++) {
      if (t <= times[i]) {
        const fraction = (t - times[i - 1]) / (times[i] - times[i - 1]);
        return values[i - 1] + fraction * (values[i] - values[i - 1]);
      }
    }
    return values[3];
  };
  const done = selectProps(p);
  const all = () => applyLoop("cycle", "out", 0);
  const first = bounce();
  expect(first.applied).toBe(1);
  expect(first.message).toContain("1 of 3 arrivals eased");
  const dynamics = p.text;
  expect(all().applied).toBe(1);
  const both = p.text;
  expect(inspectComposer()).toBe("Dynamics (Bounce Medium) + Loop (Cycle out, keys 0)");
  expect(removeLoop().applied).toBe(1);
  expect(p.text).toBe(dynamics);
  expect(removeDynamics().applied).toBe(1);
  expect(p.text).toBe("");
  expect(all().applied).toBe(1);
  const loop = p.text;
  expect(bounce().applied).toBe(1);
  expect(p.text).toBe(both);
  expect(cycle().applied).toBe(1);
  expect(inspectComposer()).toBe("Dynamics (Bounce Medium) + Loop (Cycle out, keys 1)");
  expect(all().applied).toBe(1);
  expect(applyExpression("elastic", .18, 2.5, 3.5).applied).toBe(1);
  expect(inspectComposer()).toBe("Dynamics (Elastic Hard) + Loop (Cycle out, keys 0)");
  expect(removeDynamics().applied).toBe(1);
  expect(p.text).toBe(loop);
  done(10);
});

it.each([
  [types.OneD, 1], [types.TwoD, 2], [types.ThreeD, 3],
  [types.TwoD_SPATIAL, 2], [types.TwoD_SPATIAL, 3],
  [types.ThreeD_SPATIAL, 2], [types.ThreeD_SPATIAL, 3],
])("accepts finite samples for type %i with width %i", (type, width) => {
  const p = property(width === 1 ? "Rotation" : "Position");
  p.propertyValueType = type;
  p.valueAtTime = t => {
    const x = (t - 1) * -7.25;
    return width === 1 ? x : [x, -x, 19].slice(0, width);
  };
  const done = selectProps(p);
  expect(bounce().applied).toBe(1);
  done();
});

it.each([
  NaN, Infinity, "90", null, undefined, [0], [0, 90], [0, 90, 120],
].map(value => ({ value })))("refuses invalid scalar $value before writing", ({ value }) => {
  const p = property("Rotation");
  p.valueAtTime = () => value;
  const done = selectProps(p);
  expect(cycle().message).toContain("Invalid numeric sample");
  expect(p.writes).toBe(0);
  done(0);
});

it.each([
  [types.TwoD, [1, 2, 3]], [types.ThreeD, [1, 2]],
  [types.TwoD, [NaN, 0]], [types.ThreeD, [1, Infinity, 0]],
  [types.TwoD_SPATIAL, [1]], [types.ThreeD_SPATIAL, [1, 2, 3, 4]],
] as const)("refuses invalid vectors for type %i (%j)", (type, value) => {
  const p = property("Position");
  p.propertyValueType = type;
  p.valueAtTime = () => value;
  const done = selectProps(p);
  expect(cycle().message).toMatch(/Invalid numeric sample|Nonfinite component/);
  expect(p.writes).toBe(0);
  done(0);
});

it("rolls back both writes when evaluated Position loses its inferred constant Z", () => {
  const rotation = property("Rotation", buildLoopExpression("cycle", "out", 0));
  const original = rotation.text;
  rotation.expressionEnabled = false;
  const position = property("Position");
  position.propertyValueType = types.TwoD_SPATIAL;
  position.valueAtTime = (t, pre) => pre || t < 2 ? [t, -t, 19] : [t, -t];
  const done = selectProps(rotation, position);
  const result = bounce();
  expect(result.applied).toBe(0);
  expect(result.message).toMatch(/rolled back.*Position.*Invalid numeric sample/i);
  expect([rotation.writes, rotation.text, rotation.expressionEnabled]).toEqual([2, original, false]);
  expect([position.writes, position.text, position.expressionEnabled]).toEqual([2, "", false]);
  done();
});

it("preserves disabled and enabled external expressions and refuses modified or unreadable state", () => {
  const external = property("X", " \r\nvalue + 1;\r");
  const disabled = property("Y", external.text);
  disabled.expressionEnabled = false;
  const modified = property("Z");
  selectProps(modified);
  cycle();
  modified.text += " ";
  modified.writes = 0;
  const unreadable = property("A");
  Object.defineProperty(unreadable, "expressionEnabled", { get() { throw new Error("hidden"); } });
  const props = [external, disabled, modified, unreadable];
  const before = props.map(p => p.text);
  const done = selectProps(...props);
  expect(inspectComposer()).toMatch(/Mixed selection.*External.*modified.*read expression/i);
  for (const call of [bounce, cycle, removeDynamics, removeLoop, () => applyPenner("back-out"), removePenner]) {
    const result = call();
    expect(result.applied).toBe(0);
    expect(result.message).toMatch(/External.*modified.*read expression/i);
    expect(props.map(p => p.text)).toEqual(before);
    expect(props.map(p => p.writes)).toEqual([0, 0, 0, 0]);
    expect(disabled.expressionEnabled).toBe(false);
  }
  done(0);
});

it("adopts legacy stages per property, changes either stage and removes exactly one", () => {
  const a = property("X", buildLoopExpression("pingpong", "in", 2));
  const b = property("Y", buildLoopExpression("offset", "out", 0));
  const c = property("Z", buildExpression("elastic", EXPRESSION_DEFAULTS.elastic));
  const legacy = c.text;
  const done = selectProps(a,b);
  expect(bounce().applied).toBe(2);
  expect(inspectComposer()).toMatch(/Mixed selection.*Bounce Medium.*Ping-Pong in.*Offset out/);
  expect(applyExpression("elastic", .18, 2.5, 3.5).applied).toBe(2);
  expect(inspectComposer()).toMatch(/Elastic Hard.*Ping-Pong in.*Elastic Hard.*Offset out/);
  expect(c.text).toBe(legacy);
  done(2);
  const finish = selectProps(a,b,c);
  expect(cycle().applied).toBe(3);
  expect(inspectComposer()).toMatch(/Elastic Hard.*Cycle out.*Elastic Medium.*Cycle out/);
  expect(removeDynamics().applied).toBe(3);
  expect(inspectComposer()).toBe("Loop (Cycle out, keys 1)");
  expect(removeDynamics().applied).toBe(0);
  expect(bounce().applied).toBe(3);
  expect(removeLoop().applied).toBe(3);
  expect(inspectComposer()).toBe("Dynamics (Bounce Medium)");
  expect(removeDynamics().applied).toBe(3);
  expect([a.text,b.text,c.text]).toEqual(["","",""]);
  expect(inspectComposer()).toBe("No managed stage");
  finish(5);
});

it.each(["throw", "nan", "shape", "late error", "write"])("restores prior disabled text after %s", fault => {
  const original = buildLoopExpression("cycle", "out", 0).replace("\n", "\r\n");
  const a = property("First", original);
  a.expressionEnabled = false;
  const b = property("Second", "", fault);
  const done = selectProps(a,b);
  Object.assign(b, { valueAtTime(t: number, pre: boolean) {
    if (pre) return 10*t;
    if (fault === "throw") throw new Error("Evaluation");
    if (fault === "shape") return [1,2];
    if (fault === "late error") {
      Object.defineProperty(b, "expressionError", { value: "bad sample" });
      return 10*t;
    }
    return NaN;
  } });
  const result = bounce();
  expect(result.applied).toBe(0);
  expect(result.message).toMatch(/rolled back.*Second/i);
  expect([a.writes,a.text,a.expressionEnabled,b.text,b.expressionEnabled]).toEqual([2,original,false,"",false]);
  done();
});

it("preflights the entire selection and accepts fresh wrappers and constant Z", () => {
  const position = property("Position");
  position.propertyValueType = types.TwoD_SPATIAL;
  const color = property("Color");
  color.propertyValueType = 100;
  const locked = property("Rotation");
  const invalid = property("Bad key");
  invalid.keyTime = () => { expect(position.writes).toBe(0); return NaN; };
  const sampled: boolean[] = [];
  Object.assign(position, { valueAtTime(t: number, pre: boolean) {
    sampled.push(pre);
    return [t*100, t*-50, 19];
  } });
  const done = select([
    { name: "Ball", locked: false, get selectedProperties() { return [new Proxy(position, {}), color, invalid]; } },
    { name: "Locked", locked: true, selectedProperties: [locked] },
  ]);
  expect(inspectComposer()).toBe("No managed stage");
  const result = bounce();
  expect(result.applied).toBe(1);
  expect(result.message).toMatch(/Unsupported.*Ball.*ADBE Color.*Bad key.*Locked.*ADBE Rotation/);
  expect(sampled).toContain(true);
  expect(sampled).toContain(false);
  expect(classify(position.text).kind).toBe("managed");
  expect([color.writes,locked.writes,invalid.writes]).toEqual([0,0,0]);
  done();
});

it("keeps arrival and Continue guards for both directions and validates preset inputs", () => {
  const p = property("Stopped");
  p.valueAtTime = () => 7;
  const done = selectProps(p);
  expect(bounce().message).toMatch(/Arrival is eased/);
  expect(applyLoop("continue", "in").message).toMatch(/First keyframe is eased/);
  expect(applyLoop("continue", "out").message).toMatch(/Last keyframe is eased/);
  for (const n of [NaN, Infinity, -1, 1e21]) expect(applyExpression("bounce", n, 2, 8).applied).toBe(0);
  p.numKeys = 1;
  expect(cycle().message).toContain("Needs 2+");
  expect(p.writes).toBe(0);
  done(0);
});

it("leaves absent legacy stages and unselected properties alone without opening Undo", () => {
  const prop = property("Rotation", buildLoopExpression("continue", "in", 0));
  const done = selectProps(prop);
  expect(removeDynamics().applied).toBe(0);
  expect(prop.writes).toBe(0);
  done(0);
});

it("edits Penner independently on a mixed v1 selection with one Undo per batch", () => {
  const a = property("A", v1.loop);
  const b = property("B", v1.dynamics);
  const done = selectProps(a, b);
  expect(inspectComposer()).toMatch(/Offset in.*Bounce Medium/);
  expect(removePenner().applied).toBe(0);
  expect([a.text, b.text, a.writes, b.writes]).toEqual([v1.loop, v1.dynamics, 0, 0]);
  expect(applyPenner("elastic-out").applied).toBe(2);
  expect(applyPenner("back-out").applied).toBe(2);
  expect(inspectComposer()).toMatch(/Back Out.*Offset in.*Back Out.*Bounce Medium/);
  expect(cycle().applied).toBe(2);
  expect(bounce().applied).toBe(2);
  expect(inspectComposer()).toBe("Penner (Back Out) + Dynamics (Bounce Medium) + Loop (Cycle out, keys 1)");
  expect(removePenner().applied).toBe(2);
  expect(inspectComposer()).toBe("Dynamics (Bounce Medium) + Loop (Cycle out, keys 1)");
  expect(applyPenner("bounce-in").applied).toBe(2);
  expect(removeLoop().applied).toBe(2);
  expect(removeDynamics().applied).toBe(2);
  expect(inspectComposer()).toBe("Penner (Bounce In)");
  expect(removePenner().applied).toBe(2);
  expect([a.text,b.text]).toEqual(["",""]);
  done(9);
});

it("accepts eased Rotation alone and checks Continue against Penner and Dynamics against native speed", () => {
  const p = property("Rotation");
  p.valueAtTime = t => t <= 1 ? 0 : 100;
  const done = selectProps(p);
  expect(applyPenner("back-out").applied).toBe(1);
  const original = p.text;
  expect(bounce().message).toContain("Arrival is eased");
  expect(applyLoop("continue", "out").message).toContain("Penner endpoint");
  expect(p.text).toBe(original);
  expect(applyLoop("continue", "in").applied).toBe(1);
  expect(applyPenner("back-in").message).toContain("Penner endpoint");
  p.keyValue = () => 0;
  expect(applyPenner("back-out").message).toContain("Penner endpoint");
  p.keyTime = i => i / 1000;
  expect(applyPenner("back-out").message).toContain("Insufficient span");
  done(2);
});

it.each([[types.OneD, 1], [types.TwoD, 2], [types.ThreeD, 3], [types.TwoD_SPATIAL, 2],
  [types.TwoD_SPATIAL, 3], [types.ThreeD_SPATIAL, 3]])("preflights Penner type %i width %i without key edits", (type, width) => {
  const p = property("Position");
  p.propertyValueType = type;
  p.valueAtTime = t => width === 1 ? t-1 : [t-1, 1-t, 19].slice(0,width);
  const write = vi.fn();
  Object.assign(p, { isSpatial: true, keyRoving: () => false, keySpatialAutoBezier: () => false,
    keyOutSpatialTangent: () => [.25,-.25,0].slice(0,width), keyInSpatialTangent: () => [0,0,0].slice(0,width),
    setSpatialTangentsAtKey: write, setValueAtKey: write, setTemporalEaseAtKey: write, setInterpolationTypeAtKey: write });
  const done = select([{ name: "Ball", locked: false, threeDLayer: type === types.ThreeD_SPATIAL, selectedProperties: [p] }]);
  expect(applyPenner("elastic-in-out").applied).toBe(1);
  expect(write).not.toHaveBeenCalled();
  done();
});

it.each([
  [{ keyRoving: (k: number) => k === 3 }, "Roving"],
  [{ keySpatialAutoBezier: () => true }, "Automatic"],
  [{ keyInSpatialTangent: () => [NaN,0] }, "unreadable"],
  [{ keyOutSpatialTangent: (k: number) => [0,k-1] }, "Curved"],
  [{ keyOutSpatialTangent: () => [2,0] }, "Curved"],
  [{ keyValue: (k: number) => [k,0,k] }, "constant Z"],
  [{ keyInInterpolationType: (k: number) => k === 3 ? 6614 : 6612 }, "Hold"],
  [{ keyOutInterpolationType: () => 6614 }, "Hold"],
  [{ keyInInterpolationType: () => null }, "Unreadable"],
  [{ propertyValueType: 6418 }, "Unsupported"],
] as const)("refuses unsafe Penner geometry or interpolation %#", (fault, reason) => {
  const p = Object.assign(property("Position"), { propertyValueType: types.TwoD_SPATIAL, numKeys: 3,
    isSpatial: true, keyRoving: () => false, keySpatialAutoBezier: () => false,
    keyOutSpatialTangent: () => [0,0], keyInSpatialTangent: () => [0,0],
    valueAtTime: (t: number) => [t,0] }, fault);
  const done = select([{ name: "Ball", locked: false, threeDLayer: false, selectedProperties: [p] }]);
  expect(applyPenner("bounce-out").message).toContain(reason);
  expect(p.writes).toBe(0);
  if (reason !== "Unsupported") expect(cycle().applied).toBe(1);
  done(reason === "Unsupported" ? 0 : 1);
});

it("rolls back a disabled v1 property when a Penner interior sample fails", () => {
  const a = property("Rotation", v1.loop);
  a.expressionEnabled = false;
  const b = property("Scale");
  b.valueAtTime = (t, pre) => !pre && t === 1.75 ? NaN : t;
  const done = selectProps(a, b);
  expect(applyPenner("back-out").message).toMatch(/rolled back.*Scale/i);
  expect([a.writes, a.text, a.expressionEnabled, b.text]).toEqual([2,v1.loop,false,""]);
  done();
});

it("rolls back stage removal and refuses an endpoint too short for the Continue probes", () => {
  const source = buildLoopExpression("cycle", "out", 1);
  const first = property("First", source);
  const last = property("Last", source, "write");
  const done = selectProps(first,last);
  expect(removeLoop().applied).toBe(0);
  expect([first.text, last.text]).toEqual([source, source]);
  done();
  first.keyTime = i => i / 1000;
  const checked = selectProps(first);
  expect(applyLoop("continue", "in").message).toContain("Insufficient span");
  checked(0);
});
