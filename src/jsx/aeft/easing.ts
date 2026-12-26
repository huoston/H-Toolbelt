/**
 * Easings tool — After Effects host side.
 *
 * Applies native temporal ease (influence/speed) to selected keyframes using the
 * pure engine in `shared/easing`. Only temporal ease is touched here; spatial
 * tangents (e.g. Position motion paths) are left untouched.
 *
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.1.0
 * Created: 2026-07-09
 * Modified: 2026-07-09
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { Bezier, EaseSide } from "../../shared/easing";
import { planEasing } from "../../shared/easing-plan";
import type { Mode, Target, Inspection, Sample } from "../../shared/easing-plan";
import { readExpression } from "./expression-write";

export interface ApplyEasingResult {
  applied: number;
  message: string;
}

interface State {
  index: number;
  incoming: KeyframeInterpolationType;
  outgoing: KeyframeInterpolationType;
  left: EaseSide | null;
  right: EaseSide | null;
}
interface RecordSet {
  layer: Layer;
  property: Property;
  indices: number[];
  total: number;
  states: State[];
  geometry: string[];
  reads: string[];
  failed: boolean;
}
interface Snapshot {
  comp: CompItem;
  records: RecordSet[];
  targets: Target[];
}

function check(value: boolean, reason: string) {
  if (!value) throw new Error(reason);
}
function valid(n: number) {
  return typeof n === "number" && isFinite(n);
}
function absence(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  return value instanceof Array && !value.length ? "empty array" : "";
}

// Capture the original result. A second host call could hide a transient failure.
function nativeRead<T, U>(record: RecordSet, label: string, reason: string,
    call: () => T, decode: (value: T) => U, unused = false, trace = true): U | null {
  const prefix = "readKeys · " + label + " · ";
  let stage = "call";
  let problem: string;
  let shape = "";
  try {
    const value = call();
    stage = "return read";
    const missing = absence(value);
    if (!missing) {
      shape = value instanceof Array ? "array[" + value.length + "]" : typeof value;
      const result = decode(value);
      if (trace) {
        const detail = typeof result === "object" && result !== null ? JSON.stringify(result) : String(result);
        record.reads.push(prefix + "returned " + shape + " " + detail);
      }
      return result;
    }
    if (unused) {
      record.reads.push(prefix + missing + " (unused)");
      return null;
    }
    problem = "returned " + missing;
  } catch (error) {
    const message = String(error).replace(/^Error:\s*/, "");
    problem = stage === "return read" && /^unexpected /.test(message) ? message : stage + " threw " + String(error);
    if (shape) problem += " (returned " + shape + ")";
  }
  record.failed = true;
  record.reads.push(prefix + problem);
  throw new Error(reason + ". See Selection diagnostics.");
}

function readSide<T, U>(record: RecordSet, i: number, incoming: boolean, kind: string,
    call: () => T, decode: (value: T) => U): U | null {
  const label = "K" + i + (incoming ? " in · keyIn" : " out · keyOut") + kind + "(" + i + ")";
  const reason = "Cannot read K" + i + (incoming ? " incoming" : " outgoing") +
    (kind === "SpatialTangent" ? " path" : " easing");
  return nativeRead(record, label, reason, call, decode, incoming ? i === 1 : i === record.total);
}

function tangent(record: RecordSet, i: number, incoming: boolean) {
  const p = record.property;
  const v = readSide(record, i, incoming, "SpatialTangent",
    () => incoming ? p.keyInSpatialTangent(i) : p.keyOutSpatialTangent(i), value => {
      check(value instanceof Array && (value.length === 2 || value.length === 3) &&
        valid(value[0]) && valid(value[1]) && (value.length === 2 || valid(value[2])),
        "unexpected tangent shape or component");
      return value.length === 2 ? [value[0], value[1]] : [value[0], value[1], value[2]];
    });
  record.geometry.push(v ? v.join(",") : "unused");
  return v !== null && (v[0] !== 0 || v[1] !== 0 || (v.length === 3 && v[2] !== 0));
}

function ease(record: RecordSet, i: number, incoming: boolean) {
  const p = record.property;
  return readSide(record, i, incoming, "TemporalEase",
    () => incoming ? p.keyInTemporalEase(i) : p.keyOutTemporalEase(i), v => {
      check(v instanceof Array && v.length === 1, "unexpected ease array");
      const e = v[0];
      const missing = absence(e);
      check(!missing, "unexpected [0] " + missing);
      const speed = e.speed;
      check(valid(speed), "unexpected speed " + typeof speed);
      const influence = e.influence;
      check(valid(influence) && influence >= 0.1 && influence <= 100, "unexpected influence " + typeof influence);
      return { speed, influence };
    });
}

function flag(value: boolean) {
  check(typeof value === "boolean", "unexpected flag");
  return value;
}

function keyRead<T, U>(record: RecordSet, i: number, method: string, call: () => T, decode: (value: T) => U) {
  const label = "K" + i + " · " + method + "(" + i + ")";
  return nativeRead(record, label, "Cannot read " + label, call, decode, false, false)!;
}

function state(record: RecordSet, index: number): State {
  const p = record.property;
  const type = (v: KeyframeInterpolationType) => {
    check(interpolation(v) !== "unknown", "unexpected interpolation");
    return v;
  };
  const incoming = keyRead(record, index, "keyInInterpolationType", () => p.keyInInterpolationType(index), type);
  const outgoing = keyRead(record, index, "keyOutInterpolationType", () => p.keyOutInterpolationType(index), type);
  check(!keyRead(record, index, "keyTemporalAutoBezier", () => p.keyTemporalAutoBezier(index), flag) &&
    !keyRead(record, index, "keyTemporalContinuous", () => p.keyTemporalContinuous(index), flag),
    "Separate linked or automatic temporal handles first");
  return { index, incoming, outgoing, left: ease(record, index, true),
    right: ease(record, index, false) };
}

function layerPosition(record: RecordSet): boolean {
  const layer = record.layer, p = record.property;
  check(p.matchName !== "ADBE Vector Position",
    "Shape group Position uses group coordinates. Select the layer's Transform > Position");
  if (p.matchName !== "ADBE Position") {
    check(p.propertyValueType === PropertyValueType.OneD, "Select a scalar or the layer's Transform > Position");
    return false;
  }
  check(p.propertyDepth === 2 && nativeRead(record, "propertyGroup(1)", "Cannot verify the Position group",
    () => p.propertyGroup(1), group => {
      const name = group.matchName;
      check(typeof name === "string" && !!name, "unexpected matchName " + typeof name);
      return name;
    }) === "ADBE Transform Group",
    "Position must belong to the layer's own Transform group");
  const threeD = (layer as AVLayer).threeDLayer;
  check(threeD !== true, "3D layer Position is unsupported. Select a 2D layer");
  check(threeD === false, "Cannot verify that the Position layer is 2D");
  check(p.isSeparationLeader === true && p.dimensionsSeparated === false,
    "Combined Position required. Select a separate scalar axis or rejoin dimensions");
  check(p.isSpatial === true && (p.propertyValueType === PropertyValueType.TwoD_SPATIAL ||
    p.propertyValueType === PropertyValueType.ThreeD_SPATIAL), "Layer Position must have a spatial value type");
  return true;
}

function copyValue(value: unknown, spatial: boolean): Sample["value"] {
  if (typeof value === "number" && !spatial && valid(value)) return value;
  if (spatial && value instanceof Array && valid(value[0]) && valid(value[1])) {
    if (value.length === 2) return [value[0], value[1]];
    if (value.length === 3 && valid(value[2])) return [value[0], value[1], value[2]];
  }
  throw new Error(spatial ? "unexpected Position components" : "unexpected scalar value");
}
function readKeys(record: RecordSet): Sample[] {
  const p = record.property;
  const keys: Sample[] = [];
  check(!record.layer.locked && p.canVaryOverTime, "Locked or unkeyable");
  check(readExpression(p) === "", "Existing or unreadable expression");
  const spatial = layerPosition(record);
  check(p.isInterpolationTypeValid(KeyframeInterpolationType.BEZIER), "Bezier unavailable");
  if (spatial) {
    for (let j = 1; j <= record.total; j++) {
      check(!keyRead(record, j, "keyRoving", () => p.keyRoving(j), flag), "Roving keys");
    }
  }
  for (let k = 0; k < record.indices.length; k++) {
    const i = record.indices[k];
    check(valid(i) && i >= 1 && i <= record.total && Math.floor(i) === i, "Invalid key index");
    const time = keyRead(record, i, "keyTime",
      () => p.keyTime(i), t => {
        check(valid(t), "unexpected key time");
        return t;
      });
    check(!k || (i > keys[k - 1].index && time > keys[k - 1].time), "Invalid key order");
    const value = keyRead(record, i, "keyValue",
      () => p.keyValue(i), v => copyValue(v, spatial));
    const curvedIn = spatial && tangent(record, i, true);
    const curvedOut = spatial && tangent(record, i, false);
    const s = state(record, i);
    record.states.push(s);
    keys.push({ index: i, time, value,
      holdIn: s.incoming === KeyframeInterpolationType.HOLD,
      holdOut: s.outgoing === KeyframeInterpolationType.HOLD,
      curvedIn, curvedOut });
  }
  return keys;
}

function capture(): Snapshot {
  const comp = app.project.activeItem;
  if (!(comp instanceof CompItem)) throw new Error("Open a composition first");
  const records: RecordSet[] = [];
  const targets: Target[] = [];
  const layers = comp.selectedLayers;
  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    const props = layer.selectedProperties;
    for (let j = 0; j < props.length; j++) {
      if (props[j].propertyType !== PropertyType.PROPERTY) continue;
      const p = props[j] as Property;
      const indices = p.selectedKeys.slice(0).sort((a, b) => a - b);
      const record: RecordSet = { layer, property: p, indices, total: p.numKeys, states: [], geometry: [],
        reads: [], failed: false };
      const target: Target = { label: layer.name + " / " + p.name, keys: [], count: indices.length, refusal: "" };
      if (indices.length) {
        try { target.keys = readKeys(record); }
        catch (e) {
          target.refusal = String(e).replace(/^Error:\s*/, "");
          if (record.failed) target.readFailed = true;
          else record.reads.push("readKeys · " + target.refusal);
        }
      }
      records.push(record);
      targets.push(target);
    }
  }
  return { comp, records, targets };
}

// Diagnostic failures must never authorize or prevent a write. Only numeric
// components leave the host, never expression text or document contents.
function field(read: () => string | number | boolean): string {
  try {
    const result = read();
    return result === undefined ? "n/a" : String(result);
  } catch (e) { return "unavailable"; }
}

function typeName(type: PropertyValueType): string {
  if (type === PropertyValueType.OneD) return "OneD";
  if (type === PropertyValueType.TwoD) return "TwoD";
  if (type === PropertyValueType.ThreeD) return "ThreeD";
  if (type === PropertyValueType.TwoD_SPATIAL) return "TwoD_SPATIAL";
  if (type === PropertyValueType.ThreeD_SPATIAL) return "ThreeD_SPATIAL";
  return String(type);
}

function interpolation(type: KeyframeInterpolationType): string {
  if (type === KeyframeInterpolationType.BEZIER) return "BEZIER";
  if (type === KeyframeInterpolationType.LINEAR) return "LINEAR";
  if (type === KeyframeInterpolationType.HOLD) return "HOLD";
  return "unknown";
}

function describe(record: RecordSet): string {
  const p = record.property, layer = record.layer;
  const lines = [
    field(() => layer.name) + " [" + field(() => layer.matchName) + "]",
    "threeDLayer = " + field(() => (layer as AVLayer).threeDLayer),
    "Groups = " + field(() => {
      const groups: string[] = [];
      for (let d = p.propertyDepth - 1; d > 0; d--) {
        const group = p.propertyGroup(d);
        groups.push(group ? group.name + " [" + group.matchName + "]" : String(group));
      }
      return groups.join(" > ");
    }),
    field(() => p.name) + " [" + field(() => p.matchName) + "]",
    "propertyValueType = " + field(() => typeName(p.propertyValueType)),
    "isSpatial = " + field(() => p.isSpatial),
    "isSeparationLeader = " + field(() => p.isSeparationLeader) +
      ", follower = " + field(() => p.isSeparationFollower) +
      ", dimensionsSeparated = " + field(() => p.isSeparationLeader ? p.dimensionsSeparated : "n/a"),
    "Selected keys = " + record.indices.length + " of " + record.total,
  ];
  for (let k = 0; k < record.indices.length; k++) {
    const i = record.indices[k];
    lines.push("K" + i + " at " + field(() => p.keyTime(i)) + " s · " + field(() => {
      const v = p.keyValue(i) as unknown;
      if (typeof v === "number") return "1 component [" + v + "]";
      if (!(v instanceof Array)) return "non-numeric";
      for (let j = 0; j < v.length; j++) if (typeof v[j] !== "number") return "non-numeric";
      return v.length + " components [" + v.join(", ") + "]";
    }));
    lines.push("Temporal in/out = " + field(() => interpolation(p.keyInInterpolationType(i))) +
      "/" + field(() => interpolation(p.keyOutInterpolationType(i))) +
      ", auto = " + field(() => p.keyTemporalAutoBezier(i)) +
      ", continuous = " + field(() => p.keyTemporalContinuous(i)));
    if (field(() => p.isSpatial) === "true") {
      lines.push("roving = " + field(() => p.keyRoving(i)));
    }
  }
  return lines.concat(record.reads).join("\n");
}

// Keep host objects on the host. A ticket authorizes only this exact read.
let serial = 0;
let inspected: Snapshot | null = null;
export function inspectEasing(): Inspection {
  inspected = null;
  inspected = capture();
  const diagnostics: string[] = [];
  for (let i = 0; i < inspected.records.length; i++) diagnostics.push(describe(inspected.records[i]));
  return { ticket: ++serial, targets: inspected.targets, diagnostics };
}

function sameScope(a: Snapshot, b: Snapshot): boolean {
  if (a.comp !== b.comp || JSON.stringify(a.targets) !== JSON.stringify(b.targets)) return false;
  for (let i = 0; i < a.records.length; i++) {
    const x = a.records[i], y = b.records[i];
    if (x.layer !== y.layer || x.property !== y.property || x.total !== y.total ||
        x.indices.join(",") !== y.indices.join(",") || x.geometry.join("|") !== y.geometry.join("|")) return false;
  }
  return true;
}
interface Edit {
  record: RecordSet;
  before: State;
  after: State;
}
function write(p: Property, s: State) {
  p.setInterpolationTypeAtKey(s.index, s.incoming, s.outgoing);
  // Omitting outTemporalEase mirrors the supplied ease. Only a missing physical end allows this.
  if (s.left && s.right) {
    p.setTemporalEaseAtKey(s.index, [new KeyframeEase(s.left.speed, s.left.influence)],
      [new KeyframeEase(s.right.speed, s.right.influence)]);
  } else {
    const only = (s.left || s.right)!;
    p.setTemporalEaseAtKey(s.index, [new KeyframeEase(only.speed, only.influence)]);
  }
}
function close(a: EaseSide | null, b: EaseSide | null) {
  if (!a || !b) return a === b;
  return Math.abs(a.speed - b.speed) <= 0.00001 * Math.max(1, Math.abs(b.speed)) &&
    Math.abs(a.influence - b.influence) <= 0.0001;
}
function matches(actual: State, s: State) {
  return actual.incoming === s.incoming && actual.outgoing === s.outgoing &&
    close(actual.left, s.left) && close(actual.right, s.right);
}
function verify(record: RecordSet, s: State) {
  check(matches(state(record, s.index), s), "Temporal readback mismatch at K" + s.index);
}

export function applyEasing(curve: Bezier, mode: Mode, ticket: number): ApplyEasingResult {
  const previous = inspected;
  inspected = null;
  const changed = { applied: 0, message: "Selection changed. Refresh and review before applying." };
  if (!previous || ticket !== serial) return changed;
  const edits: Edit[] = [];
  let skipped = "";
  let current: Snapshot;
  try {
    current = capture();
    if (!sameScope(previous, current)) {
      for (let i = 0; i < current.records.length; i++) {
        if (current.records[i].failed) return { applied: 0, message: current.targets[i].refusal };
      }
      return changed;
    }
    for (let i = 0; i < current.records.length; i++) {
      const before = previous.records[i].states, now = current.records[i].states;
      if (before.length !== now.length) return changed;
      for (let k = 0; k < now.length; k++) {
        if (!matches(now[k], before[k])) return changed;
      }
    }
    const plan = planEasing(current.targets, curve, mode);
    skipped = plan.skipped.length ? " Skipped " + plan.skipped.join(" / ") : "";
    if (!plan.segments) return { applied: 0, message: skipped || "Select consecutive keys." };
    for (let r = 0; r < plan.runs.length; r++) {
      const run = plan.runs[r], parts = run.segments;
      const record = current.records[run.target];
      let pos = 0;
      while (record.states[pos].index !== parts[0].start.index) pos++;
      for (let i = 0; i <= parts.length; i++) {
        const before = record.states[pos + i];
        const after = {
          index: before.index,
          incoming: i ? KeyframeInterpolationType.BEZIER : before.incoming,
          outgoing: i < parts.length ? KeyframeInterpolationType.BEZIER : before.outgoing,
          left: i ? parts[i - 1].ease.in : before.left,
          right: i < parts.length ? parts[i].ease.out : before.right,
        };
        edits.push({ record, before, after });
      }
    }
  } catch (e) {
    return { applied: 0, message: "Unable to plan. " + String(e) };
  }
  let attempted = 0;
  app.beginUndoGroup("H-Toolbelt: Apply Easing");
  try {
    while (attempted < edits.length) {
      const edit = edits[attempted++];
      write(edit.record.property, edit.after);
    }
    for (let i = 0; i < edits.length; i++) verify(edits[i].record, edits[i].after);
    check(sameScope(current, capture()), "Key data changed");
    return { applied: edits.length, message: "Applied to " + edits.length + " keyframes." + skipped };
  } catch (error) {
    let restored = true;
    for (let i = attempted - 1; i >= 0; i--) {
      try { write(edits[i].record.property, edits[i].before); }
      catch (e) { restored = false; }
    }
    try {
      for (let i = 0; i < attempted; i++) verify(edits[i].record, edits[i].before);
      if (!sameScope(current, capture())) restored = false;
    } catch (e) { restored = false; }
    return { applied: 0, message: (restored ? "Restored temporal settings. " : "Possible partial edit. Use Undo. ") + String(error) };
  } finally {
    app.endUndoGroup();
  }
}
