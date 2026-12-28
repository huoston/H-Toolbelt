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

import { isFiniteDelta, planMoves } from "../../shared/align";
import type { Aabb, AlignAction } from "../../shared/align";
import type { Vec2 } from "../../shared/anchor";
import { bezierBounds, compose, parentDelta, polystarBounds, primitiveBounds, transform } from "../../shared/path-bounds";
import type { Affine, ClosedPath } from "../../shared/path-bounds";
import type { AlignResult } from "./align";

const ROOT = "ADBE Root Vectors Group";
const GROUP = "ADBE Vector Group";
const POSITION = "ADBE Vector Position";
const EPS = 0.001;

function numberValue(v: unknown, label: string): number {
  if (typeof v !== "number" || !isFinite(v)) throw new Error("Invalid " + label);
  return v;
}

function indexValue(v: number, label: string): number {
  if (numberValue(v, label) < 1 || Math.floor(v) !== v) throw new Error("Invalid " + label);
  return v;
}

function pair(v: unknown, label: string): Vec2 {
  if (!(v instanceof Array) || !isFiniteDelta(v as Vec2)) throw new Error("Invalid " + label);
  return [v[0], v[1]];
}

function child(group: PropertyGroup, name: string): PropertyGroup {
  const p = group.property(name);
  if (!p || p.matchName !== name) throw new Error("Missing " + name);
  return p as PropertyGroup;
}

function read(group: PropertyGroup, key: string, time: number, fixed = true): unknown {
  try {
    const p = group.property(key) as Property;
    if (!p || p.matchName !== key) throw new Error("Missing property");
    if (fixed && (p.numKeys !== 0 || p.expressionEnabled !== false ||
        (p.canSetExpression !== false && p.expression !== ""))) {
      throw new Error("Needs a static value without expressions");
    }
    return p.valueAtTime(time, false);
  } catch (e) {
    throw new Error(key + " · " + String(e));
  }
}

function layerMatrix(layer: AVLayer, time: number): Affine {
  if (layer.locked !== false) throw new Error("Locked layer");
  if (layer.threeDLayer !== false) throw new Error("Requires a 2D layer");
  if (layer.parent !== null) throw new Error("Parented layer");
  if (layer.autoOrient !== AutoOrientType.NO_AUTO_ORIENT) throw new Error("Unsupported auto-orientation");
  const t = child(layer, "ADBE Transform Group");
  if ((t.property("ADBE Position") as Property).dimensionsSeparated !== false) {
    throw new Error("Separated layer Position");
  }
  return transform(pair(read(t, "ADBE Anchor Point", time, false), "layer anchor"),
    pair(read(t, "ADBE Position", time, false), "layer position"),
    pair(read(t, "ADBE Scale", time, false), "layer scale"),
    numberValue(read(t, "ADBE Rotate Z", time, false), "layer rotation"));
}

function geometry(contents: PropertyGroup, root: boolean): PropertyGroup | null {
  const n = numberValue(contents.numProperties, "Contents count");
  if (n < 0 || n !== Math.floor(n)) throw new Error("Invalid Contents count");
  let path: PropertyGroup | null = null;
  for (let i = 1; i <= n; i++) {
    const item = contents.property(i);
    const name = item.matchName;
    if (name === "ADBE Vector Graphic - Fill" || name === "ADBE Vector Graphic - Stroke" ||
        name === "ADBE Vector Graphic - G-Fill" || name === "ADBE Vector Graphic - G-Stroke") continue;
    const label = item.name + " [" + name + "]";
    if (name === GROUP) {
      if (root) continue;
      throw new Error("Nested group " + label);
    }
    if (name !== "ADBE Vector Shape - Rect" && name !== "ADBE Vector Shape - Ellipse" &&
        name !== "ADBE Vector Shape - Star" && name !== "ADBE Vector Shape - Group") {
      throw new Error("Unsupported filter or item " + label);
    }
    if (root) continue;
    if (path) throw new Error("Compound geometry at " + label);
    path = item as PropertyGroup;
  }
  if (!root && !path) throw new Error("No supported path in Contents");
  return path;
}

function bounds(path: PropertyGroup, m: Affine, time: number): Aabb {
  const num = (key: string) => numberValue(read(path, key, time), key);
  const vec = (key: string) => pair(read(path, key, time), key);
  const sharp = (key: string) => {
    if (num(key) !== 0) throw new Error(key + " must be zero");
  };
  if (path.matchName === "ADBE Vector Shape - Group") {
    return bezierBounds(m, read(path, "ADBE Vector Shape", time) as ClosedPath);
  }
  if (path.matchName === "ADBE Vector Shape - Rect") {
    sharp("ADBE Vector Rect Roundness");
    return primitiveBounds(m, vec("ADBE Vector Rect Position"), vec("ADBE Vector Rect Size"), false);
  }
  if (path.matchName === "ADBE Vector Shape - Ellipse") {
    return primitiveBounds(m, vec("ADBE Vector Ellipse Position"), vec("ADBE Vector Ellipse Size"), true);
  }
  const type = num("ADBE Vector Star Type");
  let inner: number | null = null;
  // AE spells both Polystar match names "Roundess".
  sharp("ADBE Vector Star Outer Roundess");
  if (type === 1) {
    sharp("ADBE Vector Star Inner Roundess");
    inner = num("ADBE Vector Star Inner Radius");
  } else if (type !== 2) {
    throw new Error("Unknown ADBE Vector Star Type");
  }
  return polystarBounds(m, vec("ADBE Vector Star Position"), num("ADBE Vector Star Points"),
    num("ADBE Vector Star Rotation"), num("ADBE Vector Star Outer Radius"), inner);
}

interface Target {
  index: number;
  name: string;
  label: string;
}

function selected(layer: Layer): Target[] {
  const result: Target[] = [];
  const props = layer.selectedProperties;
  if (!(props instanceof Array)) throw new Error("Unreadable property selection");
  const seen: boolean[] = [];
  let other = "";
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const name = p.matchName;
    const label = p.name + " [" + name + "]";
    if (name !== GROUP) {
      if (!name || name === ROOT || name.indexOf("ADBE Vector") === 0 || name === "ADBE Mask Shape") {
        throw new Error(label + " · Select whole groups, not paths, vertices or properties.");
      }
      other = label;
      continue;
    }
    if (p.parentProperty.matchName !== ROOT || p.propertyDepth !== 2) {
      throw new Error("Nested group " + label);
    }
    const index = indexValue(p.propertyIndex, "group index");
    if (seen[index]) continue;
    seen[index] = true;
    result.push({ index, name: p.name, label: "Contents[" + index + "] " + label });
  }
  if (result.length && other) throw new Error("Mixed group and property selection at " + other);
  return result;
}

interface Sample {
  prop: Property;
  position: Vec2;
  box: Aabb;
}

function measure(root: PropertyGroup, target: Target, layer: Affine, time: number): Sample {
  const group = root.property(target.index) as PropertyGroup;
  if (!group || group.matchName !== GROUP || group.name !== target.name ||
      group.propertyIndex !== target.index) throw new Error("Group identity changed");
  const t = child(group, "ADBE Vector Transform Group");
  if (read(t, "ADBE Vector Skew", time) !== 0) throw new Error("ADBE Vector Skew must be zero");
  const position = pair(read(t, POSITION, time), POSITION);
  const local = transform(pair(read(t, "ADBE Vector Anchor", time), "group anchor"), position,
    pair(read(t, "ADBE Vector Scale", time), "group scale"),
    numberValue(read(t, "ADBE Vector Rotation", time), "group rotation"));
  const path = geometry(child(group, "ADBE Vectors Group"), false) as PropertyGroup;
  try {
    const box = bounds(path, compose(layer, local), time);
    return { prop: t.property(POSITION) as Property, position, box };
  } catch (e) {
    throw new Error(path.name + " [" + path.matchName + "] · " + String(e));
  }
}

function matches(a: Vec2, b: Vec2): boolean {
  return Math.abs(a[0] - b[0]) <= EPS && Math.abs(a[1] - b[1]) <= EPS;
}

function shifted(a: Aabb, b: Aabb, delta: Vec2): boolean {
  return Math.abs(b.minX - a.minX - delta[0]) <= EPS && Math.abs(b.maxX - a.maxX - delta[0]) <= EPS &&
    Math.abs(b.minY - a.minY - delta[1]) <= EPS && Math.abs(b.maxY - a.maxY - delta[1]) <= EPS;
}

/** Only an unambiguous layer selection may fall through to the layer writer. */
export function tryGroupAction(comp: CompItem, action: AlignAction, frame: Aabb | null,
  minimum: number, verb: string, undo: string): AlignResult | null {
  let scope = "Selection";
  let context = "";
  let opened = false;
  const attempted: number[] = [];
  const samples: Sample[] = [];
  let targets: Target[] = [];
  try {
    const layers = comp.selectedLayers;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (layer.matchName !== "ADBE Vector Layer") continue;
      scope = "Shape groups · " + layer.name;
      targets = selected(layer);
      if (targets.length) {
        if (layers.length !== 1) throw new Error(targets[0].label + " · Select groups on one layer only.");
        break;
      }
    }
    if (!targets.length) return null;

    const owner = layers[0] as AVLayer;
    const compId = indexValue(comp.id, "composition ID");
    const layerId = indexValue(owner.id, "layer ID (AE 22+ required)");
    const time = numberValue(comp.time, "composition time");
    const matrix = layerMatrix(owner, time);
    const root = child(owner, ROOT);
    context = "Contents";
    geometry(root, true);
    const boxes: Aabb[] = [];
    for (let i = 0; i < targets.length; i++) {
      context = targets[i].label;
      const sample = measure(root, targets[i], matrix, time);
      samples.push(sample);
      boxes.push(sample.box);
    }
    if (targets.length < minimum) throw new Error("Select " + minimum + "+ groups to distribute.");
    const moves = planMoves(boxes, action, frame);
    const next: Vec2[] = [];
    const changes: number[] = [];
    for (let i = 0; i < targets.length; i++) {
      context = targets[i].label;
      const delta = parentDelta(matrix, moves[i]);
      const p = samples[i].position;
      next.push(pair([p[0] + delta[0], p[1] + delta[1]], POSITION));
      if (matches(moves[i], [0, 0])) next[i] = p;
      else changes.push(i);
    }
    if (!changes.length) return { applied: 0, unchanged: true, message: scope + " · Already in place." };

    const current = app.project.activeItem;
    if (!(current instanceof CompItem) || current.id !== compId || current.time !== time) {
      throw new Error("Composition changed");
    }
    const live = current.selectedLayers;
    if (live.length !== 1 || live[0].id !== layerId) throw new Error("Layer selection changed");
    const fresh = selected(live[0]);
    if (fresh.length !== targets.length) throw new Error("Group selection changed");
    const liveRoot = child(live[0], ROOT);
    geometry(liveRoot, true);
    const parent = layerMatrix(live[0] as AVLayer, time);
    if (matrix.a !== parent.a || matrix.b !== parent.b || matrix.c !== parent.c || matrix.d !== parent.d ||
        matrix.x !== parent.x || matrix.y !== parent.y) throw new Error("Layer transform changed");
    for (let i = 0; i < targets.length; i++) {
      context = targets[i].label;
      const s = measure(liveRoot, targets[i], parent, time);
      if (fresh[i].index !== targets[i].index || fresh[i].name !== targets[i].name ||
          samples[i].position[0] !== s.position[0] || samples[i].position[1] !== s.position[1] ||
          !shifted(samples[i].box, s.box, [0, 0])) throw new Error("Selection or geometry changed");
      samples[i] = s;
    }

    app.beginUndoGroup(undo);
    opened = true;
    for (let k = 0; k < changes.length; k++) {
      const i = changes[k];
      context = targets[i].label;
      attempted.push(i);
      samples[i].prop.setValue(next[i]);
    }
    const after = layerMatrix(live[0] as AVLayer, time);
    for (let i = 0; i < targets.length; i++) {
      context = targets[i].label;
      const s = measure(liveRoot, targets[i], after, time);
      if (!matches(s.position, next[i]) || !shifted(samples[i].box, s.box, moves[i])) {
        throw new Error("Position or path bounds verification failed");
      }
    }
    return { applied: changes.length, message: scope + " · " + verb + " " + changes.length + " group(s)." };
  } catch (e) {
    let message = scope + " · " + context + " " + String(e);
    const failed: string[] = [];
    for (let k = attempted.length - 1; k >= 0; k--) {
      const i = attempted[k];
      const s = samples[i];
      try {
        s.prop.setValue(s.position);
        if (!matches(pair(s.prop.value, POSITION), s.position)) failed.push(targets[i].label);
      } catch (restoreError) {
        failed.push(targets[i].label);
      }
    }
    if (failed.length) message = "Use Undo. Could not restore " + failed.join(", ") + " · " + message;
    else if (attempted.length) message += " · Positions restored.";
    return { applied: 0, message };
  } finally {
    if (opened) app.endUndoGroup();
  }
}
