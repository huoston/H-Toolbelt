/**
 * H-Toolbelt — controlled failures at the After Effects property boundary.
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-13
 * Modified: 2026-12-13
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { afterEach, expect, it, vi } from "vitest";
import { applyExpression, clearExpressions, inspectComposer, removeDynamics } from "./jsx/aeft/expressions";
import { buildLoopExpression } from "./shared/loop";
import { buildExpression, EXPRESSION_DEFAULTS } from "./shared/expressions";
import { classify } from "./shared/expression-composer";
import { applyLoop, removeLoop } from "./jsx/aeft/loop";
import { setLayerAnchor, setShapeGroupAnchor } from "./jsx/aeft/anchor";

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
  vi.stubGlobal("PropertyValueType", { OneD: 1, TwoD_SPATIAL: 2, ThreeD: 3 });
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
    canSetExpression: true, numKeys: 2, propertyType: 1, propertyValueType: 1,
    keyTime: (i: number) => i, valueAtTime: (t: number) => t * 10,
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

it("updates a managed Loop without losing Dynamics, in either order", () => {
  const a = property("A"), b = property("B");
  const bounce = () => applyExpression("bounce", .1, 2.5, 6);
  const cycle = () => applyLoop("cycle", "out", 1);
  for (const [target, actions] of [[a, [bounce, cycle]], [b, [cycle, bounce]]] as const) {
    for (const action of actions) {
      const done = select([{ name: "Test", locked: false, selectedProperties: [target] }]);
      expect(action().applied).toBe(1);
      done();
    }
  }
  expect(a.text).toBe(b.text);
  expect(a.text).toContain("bounce 0.1 2.5 6");
  expect(a.text).toContain("cycle out 1");
});

function selectProps(...props: ReturnType<typeof property>[]) {
  return select([{ name: "Ball", locked: false, selectedProperties: props }]);
}

const bounce = () => applyExpression("bounce", .1, 2.5, 6);
const cycle = () => applyLoop("cycle", "out", 1);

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
  for (const call of [bounce, cycle, removeDynamics, removeLoop]) {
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
  position.propertyValueType = 2;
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
