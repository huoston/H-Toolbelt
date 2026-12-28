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

import { isFiniteAabb, isFiniteDelta } from "./align";
import type { Aabb } from "./align";
import type { Vec2 } from "./anchor";

export interface Affine {
  a: number; b: number; c: number; d: number;
  x: number; y: number;
}

export interface ClosedPath {
  closed: boolean;
  vertices: Vec2[];
  inTangents: Vec2[];
  outTangents: Vec2[];
}

function finite(n: number): number {
  if (typeof n !== "number" || !isFinite(n)) throw new Error("Nonfinite geometry");
  return n;
}

function point(p: Vec2): Vec2 {
  if (!isFiniteDelta(p)) throw new Error("Invalid path point");
  return p;
}

function determinant(m: Affine): number {
  const det = finite(m.a * m.d - m.b * m.c);
  const norm = Math.max(1, Math.abs(m.a), Math.abs(m.b), Math.abs(m.c), Math.abs(m.d));
  if (Math.abs(det) <= 1e-12 * norm * norm) throw new Error("Singular or unstable scale");
  return det;
}

export function transform(anchor: Vec2, position: Vec2, scale: Vec2, degrees: number): Affine {
  point(anchor);
  point(position);
  point(scale);
  const angle = finite(degrees) * Math.PI / 180;
  const a = Math.cos(angle) * scale[0] / 100;
  const b = Math.sin(angle) * scale[0] / 100;
  const c = -Math.sin(angle) * scale[1] / 100;
  const d = Math.cos(angle) * scale[1] / 100;
  const x = finite(position[0] - a * anchor[0] - c * anchor[1]);
  const y = finite(position[1] - b * anchor[0] - d * anchor[1]);
  const m = { a, b, c, d, x, y };
  determinant(m);
  return m;
}

function project(m: Affine, p: Vec2): Vec2 {
  point(p);
  return point([m.a * p[0] + m.c * p[1] + m.x, m.b * p[0] + m.d * p[1] + m.y]);
}

export function compose(layer: Affine, group: Affine): Affine {
  const origin = project(layer, [group.x, group.y]);
  const m = {
    a: layer.a * group.a + layer.c * group.b,
    b: layer.b * group.a + layer.d * group.b,
    c: layer.a * group.c + layer.c * group.d,
    d: layer.b * group.c + layer.d * group.d,
    x: origin[0], y: origin[1],
  };
  determinant(m);
  return m;
}

// Group Position translates in layer space, outside the group's linear transform.
export function parentDelta(layer: Affine, delta: Vec2): Vec2 {
  point(delta);
  const det = determinant(layer);
  return point([(layer.d * delta[0] - layer.c * delta[1]) / det,
    (layer.a * delta[1] - layer.b * delta[0]) / det]);
}

export function primitiveBounds(m: Affine, center: Vec2, size: Vec2, ellipse: boolean): Aabb {
  const p = project(m, center);
  point(size);
  function extent(a: number, b: number): number {
    const u = a * size[0] / 2;
    const v = b * size[1] / 2;
    if (ellipse) return Math.sqrt(u * u + v * v);
    return Math.abs(u) + Math.abs(v);
  }
  const w = extent(m.a, m.c);
  const h = extent(m.b, m.d);
  return { minX: finite(p[0] - w), maxX: finite(p[0] + w),
    minY: finite(p[1] - h), maxY: finite(p[1] + h) };
}

function include(box: Aabb, p: Vec2): void {
  box.minX = Math.min(box.minX, p[0]);
  box.maxX = Math.max(box.maxX, p[0]);
  box.minY = Math.min(box.minY, p[1]);
  box.maxY = Math.max(box.maxY, p[1]);
}

export function polystarBounds(m: Affine, center: Vec2, points: number,
  rotation: number, outer: number, inner: number | null): Aabb {
  point(center);
  if (finite(points) < 2 || points !== Math.floor(points) || points > 10000) {
    throw new Error("Expected 2–10000 integer points");
  }
  finite(outer);
  if (inner !== null) finite(inner);
  const count = inner === null ? points : points * 2;
  const start = (finite(rotation) - 90) * Math.PI / 180;
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < count; i++) {
    const angle = start + 2 * Math.PI * i / count;
    let r = outer;
    if (inner !== null && i % 2 === 1) r = inner;
    include(box, project(m, [center[0] + r * Math.cos(angle), center[1] + r * Math.sin(angle)]));
  }
  return box;
}

// Solve B'(t)/3 from adjacent control point differences, including the linear case.
function extrema(p: number, q: number, r: number, s: number, roots: number[]): void {
  const c = q - p;
  const b = 2 * (r - q - c);
  const a = s - r - b - c;
  if (a === 0) {
    if (b !== 0) roots.push(-c / b);
    return;
  }
  const disc = finite(b * b - 4 * a * c);
  if (disc < 0) return;
  const h = -0.5 * (b + (b < 0 ? -Math.sqrt(disc) : Math.sqrt(disc)));
  roots.push(h / a);
  if (h !== 0) roots.push(c / h);
}

function control(m: Affine, vertex: Vec2, tangent: Vec2): Vec2 {
  point(vertex);
  point(tangent);
  return project(m, [vertex[0] + tangent[0], vertex[1] + tangent[1]]);
}

export function bezierBounds(m: Affine, path: ClosedPath): Aabb {
  const n = path.vertices.length;
  if (path.closed !== true || n < 2 || path.inTangents.length !== n || path.outTangents.length !== n) {
    throw new Error("Expected a closed Bezier path with matching tangents");
  }
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const p = project(m, path.vertices[i]);
    const q = control(m, path.vertices[i], path.outTangents[i]);
    const r = control(m, path.vertices[j], path.inTangents[j]);
    const s = project(m, path.vertices[j]);
    include(box, p);
    const roots: number[] = [];
    for (let k = 0; k < 2; k++) extrema(p[k], q[k], r[k], s[k], roots);
    for (let k = 0; k < roots.length; k++) {
      const t = roots[k];
      if (t <= 0 || t >= 1) continue;
      const u = 1 - t;
      const v: Vec2 = [0, 0];
      for (let d = 0; d < 2; d++) {
        v[d] = u*u*u*p[d] + 3*u*u*t*q[d] + 3*u*t*t*r[d] + t*t*t*s[d];
      }
      include(box, point(v));
    }
  }
  if (!isFiniteAabb(box)) throw new Error("Invalid Bezier bounds");
  return box;
}
