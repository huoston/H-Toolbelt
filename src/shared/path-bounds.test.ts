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

import { expect, it } from "vitest";
import { compAabb, planMoves } from "./align";
import { bezierBounds, compose, parentDelta, polystarBounds, primitiveBounds, transform } from "./path-bounds";
import type { ClosedPath } from "./path-bounds";

const unit = transform([0, 0], [0, 0], [100, 100], 0);
const frame = compAabb(200, 100);
const a = primitiveBounds(unit, [40, 30], [20, 10], false);
const b = primitiveBounds(unit, [80, 60], [40, 30], true);

it.each([
  ["left", [-30, 0], [-30, 0]], ["hcenter", [60, 0], [-15, 0]], ["right", [150, 0], [0, 0]],
  ["top", [0, -25], [0, -20]], ["vcenter", [0, 20], [0, -10]], ["bottom", [0, 65], [0, 0]],
] as const)("plans %s from original bounds", (action, comp, selection) => {
  expect(planMoves([a, b], action, frame)[0]).toEqual(comp);
  expect(planMoves([a, b], action, null)[1]).toEqual(selection);
});

it("preserves order, breaks ties by index and keeps selection extremes", () => {
  expect(planMoves([b, a, a], "x", frame)).toEqual([[100, 0], [-30, 0], [55, 0]]);
  expect(planMoves([b, a, a], "y", null)).toEqual([[0, 0], [0, 0], [0, 15]]);
});

it("uses the layer inverse alone for group translations", () => {
  const layer = transform([10, 20], [100, 50], [-200, 50], 90);
  const m = compose(layer, transform([1, 2], [10, 20], [50, -300], 90));
  const box = primitiveBounds(m, [1, 2], [8, 4], false);
  expect(box.minX).toBeCloseTo(99);
  expect(box.maxY).toBeCloseTo(62);
  const d = parentDelta(layer, [10, 8]);
  expect(d[0]).toBeCloseTo(-4);
  expect(d[1]).toBeCloseTo(-20);
});

it("uses ellipse support along each projected axis, not rectangle corners", () => {
  const m = transform([0, 0], [7, 0], [-200, 50], 45);
  const box = primitiveBounds(m, [0, 0], [10, 20], true);
  expect(box.minX).toBeCloseTo(7 - Math.sqrt(62.5), 10);
  expect(box.maxY).toBeCloseTo(Math.sqrt(62.5), 10);
});

it("handles polygon orientation and alternating star radii", () => {
  expect(polystarBounds(unit, [3, 5], 3, 0, 10, null).maxY).toBeCloseTo(10);
  expect(polystarBounds(unit, [3, 5], 4, 45, 10, 9).minX).toBeCloseTo(-6);
  expect(() => polystarBounds(unit, [0, 0], 3.5, 0, 5, 2)).toThrow("integer");
});

const path: ClosedPath = {
  closed: true, vertices: [[10, 10], [30, 10]],
  outTangents: [[0, 20], [0, 0]], inTangents: [[0, 0], [0, 20]],
};
it("projects relative controls before solving interior extrema on both axes", () => {
  expect(bezierBounds(unit, path).maxY).toBeCloseTo(25);
  const box = bezierBounds(transform([10, 10], [0, 0], [100, 100], 45), path);
  expect(box.minX).toBeCloseTo(-20 * (1 - 1 / Math.sqrt(2)), 9);
  expect(box.maxY).toBeCloseTo(20, 9);
  expect(() => bezierBounds(unit, { ...path, closed: false })).toThrow("closed");
});

it("rejects singular and unusable values before planning writes", () => {
  for (const x of [0, 1e-14, NaN, Infinity]) {
    expect(() => transform([0, 0], [0, 0], [x, 100], 0)).toThrow();
  }
  expect(() => parentDelta(unit, [NaN, 1])).toThrow();
  expect(() => primitiveBounds(unit, [0, 0], [0, Infinity], true)).toThrow();
  expect(() => bezierBounds(unit, { ...path, inTangents: [[NaN, 0], [0, 0]] })).toThrow();
});
