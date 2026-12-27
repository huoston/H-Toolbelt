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
import { applyExpression, clearExpressions } from "./jsx/aeft/expressions";
import { applyLoop } from "./jsx/aeft/loop";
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
  vi.stubGlobal("PropertyValueType", { OneD: 1 });
  vi.stubGlobal("app", { project: { activeItem: new Comp(layers) }, beginUndoGroup, endUndoGroup });
  return () => {
    expect(beginUndoGroup).toHaveBeenCalledTimes(1);
    expect(endUndoGroup).toHaveBeenCalledTimes(1);
  };
}
afterEach(() => { vi.unstubAllGlobals(); });

function property(name: string, text = "", fault = "") {
  return {
    name, text, reads: 0, writes: 0, expressionEnabled: !!text,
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
    const done = select([{ selectedProperties: [bad, external] }]);
    const result = run();
    expect(bad.reads).toBeGreaterThan(0);
    expect([bad.writes, external.writes, result.applied]).toEqual([0, 0, 0]);
    expect(result.message).toMatch(/read.*Opacity/i);
    done();
  });
  it.each(["write", "invalid", "disabled"])(name + " recovers %s and continues", (fault) => {
    const bad = property("Rotation", "", fault);
    const good = property("Opacity");
    const done = select([{ selectedProperties: [bad, good] }]);
    const result = run();
    expect(bad.writes).toBeGreaterThan(0);
    expect(bad.text).toBe("");
    expect(good.expressionEnabled).toBe(true);
    expect(result.applied).toBe(1);
    expect(result.message).toContain("Rotation");
    done();
  });
}

it("reports every failed property and calls for Undo when restoration fails", () => {
  const list = ["A", "B", "C", "Last"].map(name => property(name, "", "stuck"));
  const done = select([{ selectedProperties: list }]);
  const result = applyLoop("cycle", "out", 0);
  expect(list[3].writes).toBe(2);
  expect(result.message).toMatch(/partial.*Undo.*Last/);
  expect(result.applied).toBe(0);
  done();
});

it("Clear restores disabled external text and identifies failures", () => {
  const bad = property("Scale", "value * 3", "write");
  bad.expressionEnabled = false;
  const hidden = property("Opacity", "value", "read");
  const good = property("Rotation", "value + 1");
  const done = select([{ selectedProperties: [bad, hidden, good] }]);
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
