/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-28
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { afterEach, expect, it, vi } from "vitest";
import { fixture } from "../scripts/align-fixture.mjs";
import { alignLayers, distributeLayers } from "./jsx/aeft/align";

function setup() {
  const f = fixture();
  for (const [key, value] of Object.entries(f.globals)) vi.stubGlobal(key, value);
  return f;
}
afterEach(() => vi.unstubAllGlobals());

it("measures before writes, deduplicates fresh wrappers and skips redundant Undo", () => {
  const f = setup();
  f.owner.selectedProperties.push({ ...f.root.items[1] });
  const move = () => alignLayers("hcenter", "comp");
  expect(move().applied).toBe(3);
  expect(f.positions.map(p => p.value)).toEqual([[100,20], [100,50], [100,120], [160,160]]);
  expect(f.layerPosition.value).toEqual([0,0]);
  expect(f.events.slice(0, f.events.indexOf("begin")).filter(e => e === "read ADBE Vector Rect Size")).toHaveLength(6);
  expect(move().unchanged).toBe(true);
  expect(f.events.filter(e => !e.startsWith("read"))).toEqual(["begin", ...Array(3).fill("write ADBE Vector Position"), "end"]);
});

it("routes a whole layer through the existing animated Position writer", () => {
  const f = setup();
  f.owner.selectedProperties = [];
  const keys = [{ time: 0, value: [0,0,7], ease: 50 }, { time: 1, value: [0,30,7], ease: 80 }];
  Object.assign(f.layerPosition, { numKeys: 2, keyTime: (i: number) => keys[i-1].time,
    keyValue: (i: number) => keys[i-1].value,
    setValueAtTime(t: number, v: number[]) { keys[t].value = v; } });
  expect(alignLayers("left", "comp").applied).toBe(1);
  expect(keys).toEqual([{ time: 0, value: [-10,0,7], ease: 50 }, { time: 1, value: [-10,30,7], ease: 80 }]);
  expect(f.positions[0].value).toEqual([20,20]);
});

it.each(["x", "y"])("enforces distribution minimums on %s", axis => {
  const f = setup();
  f.owner.selectedProperties.pop();
  expect(distributeLayers(axis, "selection").message).toContain("3+");
  expect(distributeLayers(axis, "comp").applied).toBe(2);
  f.owner.selectedProperties.pop();
  expect(distributeLayers(axis, "comp").message).toContain("2+");
  expect(f.events.filter(e => e === "begin")).toHaveLength(1);
});

it("moves Position through the layer inverse with transformed group and layer anchors", () => {
  const f = setup();
  f.owner.selectedProperties.length = 1;
  f.transform.property("ADBE Anchor Point").value = [20,20];
  f.transform.property("ADBE Rotate Z").value = 90;
  f.transform.property("ADBE Scale").value = [-200,50];
  f.transforms[0].property("ADBE Vector Rotation").value = 90;
  f.transforms[0].property("ADBE Vector Anchor").value = [2,5];
  f.transforms[0].property("ADBE Vector Scale").value = [50,-100];
  expect(alignLayers("left", "comp").applied).toBe(1);
  expect(f.positions[0].value[0]).toBeCloseTo(20);
  expect(f.positions[0].value[1]).toBeCloseTo(16);
  expect(alignLayers("left", "comp").unchanged).toBe(true);
});

it("accepts a path container, ellipse and sharp polystar", () => {
  const { group, prop, contents, positions } = setup();
  contents[0].items[0] = group("ADBE Vector Shape - Group", prop("ADBE Vector Shape", {
    closed: true, vertices: [[0,0],[10,0]], inTangents: [[0,0],[0,20]], outTangents: [[0,20],[0,0]],
  }));
  contents[1].items[0] = group("ADBE Vector Shape - Ellipse",
    prop("ADBE Vector Ellipse Size", [20,40]), prop("ADBE Vector Ellipse Position", [0,5]));
  contents[2].items[0] = group("ADBE Vector Shape - Star", prop("ADBE Vector Star Type", 1),
    prop("ADBE Vector Star Points", 4), prop("ADBE Vector Star Rotation", 0),
    prop("ADBE Vector Star Outer Radius", 30), prop("ADBE Vector Star Inner Radius", 10),
    prop("ADBE Vector Star Inner Roundess", 0), prop("ADBE Vector Star Outer Roundess", 0),
    prop("ADBE Vector Star Position", [0,0]));
  expect(alignLayers("bottom", "comp").applied).toBe(3);
  expect(positions.map(p => p.value[1])).toEqual([185,175,170,160]);
});

type Fixture = ReturnType<typeof setup>;
const refusals: [string, (f: Fixture) => void][] = [
  ["one layer", f => f.comp.layers.push({ ...f.owner, id: 8, selectedProperties: [] })],
  ["one layer", f => f.comp.layers.push({ ...f.owner, id: 9 })],
  ["vertices", f => f.owner.selectedProperties = [f.prop("ADBE Vector Shape", {})]],
  ["Mixed", f => f.owner.selectedProperties.push(f.layerPosition)],
  ["Nested", f => f.owner.selectedProperties[0].propertyDepth = 4],
  ["Nested", f => f.contents[2].items.push(f.group("ADBE Vector Group"))],
  ["Repeater", f => f.root.items.push(f.group("ADBE Vector Filter - Repeater"))],
  ["Unknown", f => f.contents[2].items.push(f.group("ADBE Vector Filter - Unknown"))],
  ["Compound", f => f.contents[2].items.push(f.group("ADBE Vector Shape - Ellipse"))],
  ["Roundness", f => f.contents[2].items[0].items[2].value = 1],
  ["static", f => f.contents[2].items[0].items[0].numKeys = 1],
  ["expressions", f => f.positions[2].expression = "value"],
  ["Skew", f => f.transforms[2].property("ADBE Vector Skew").value = 5],
  ["Singular", f => f.transform.property("ADBE Scale").value = [0,100]],
  ["Invalid", f => f.positions[2].value = [NaN, 0]],
  ["auto-orientation", f => f.owner.autoOrient = 4213],
  ["Parented", f => f.owner.parent = {}],
  ["2D", f => f.owner.threeDLayer = true],
  ["identity", f => f.root.items[2] = { ...f.root.items[2], name: "Replacement" }],
];
it.each(refusals)("rejects the batch without layer fallback for %s", (reason, mutate) => {
  const f = setup();
  mutate(f);
  const result = alignLayers("left", "selection");
  expect(result.message).toContain(reason);
  expect(result.message).toContain("Artwork");
  expect(f.events.filter(e => !e.startsWith("read"))).toEqual([]);
});

it.each(["throw", "ignored", "stuck"])("restores attempted positions after a %s write", fault => {
  const f = setup();
  let calls = 0;
  const p = f.positions[1];
  p.setValue = (value: number[]) => {
    if (++calls === 1) {
      if (fault === "ignored") return;
      p.value = value;
      throw new Error("write failed");
    }
    if (fault === "stuck") throw new Error("restore failed");
    p.value = value;
  };
  const result = alignLayers("right", "comp");
  expect(result.applied).toBe(0);
  expect(result.message).toMatch(fault === "stuck" ? /Use Undo.*Box 50/ : /Positions restored/);
  expect(f.positions[0].value).toEqual([20,20]);
  if (fault !== "stuck") expect(p.value).toEqual([50,50]);
  expect(f.positions[2].value).toEqual([120,120]);
  expect(f.events.filter(e => e === "begin" || e === "end")).toEqual(["begin","end"]);
});

it("refuses a changed native layer ID before opening Undo", () => {
  const f = setup();
  let id = 5;
  Object.defineProperty(f.owner, "id", { enumerable: true, get: () => id++ });
  expect(alignLayers("left", "comp").message).toContain("selection changed");
  expect(f.events).not.toContain("begin");
});

it("keeps layer restrictions and avoids empty Undo groups", () => {
  const f = setup();
  f.owner.selectedProperties = [];
  f.layerPosition.value = [-10,0];
  expect(alignLayers("left", "comp").unchanged).toBe(true);
  f.layerPosition.expressionEnabled = true;
  expect(alignLayers("right", "comp").message).toContain("expression");
  expect(f.events).not.toContain("begin");
});
