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
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { Bezier, EaseSide } from "../../shared/easing";
import { planEasing } from "../../shared/easing-plan";
import type { Mode, Target, Inspection, Sample } from "../../shared/easing-plan";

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
  identity: string | null;
}
interface Snapshot {
  comp: CompItem;
  compId: number | null;
  records: RecordSet[];
  targets: Target[];
}

function check(value: boolean, reason: string) {
  if (!value) throw new Error(reason);
}
// Only explicit unsupported cases may be skipped alongside eligible properties.
function supported(value: boolean, reason: string) {
  if (!value) throw reason;
}
function errorText(error: unknown, details = true): string {
  function part(key: string): string {
    try {
      const value = (error as any)[key];
      return typeof value === "string" || typeof value === "number" ? String(value) : "";
    } catch (_) { return ""; }
  }
  const name = part("name"), message = part("message");
  let text = message ? (name ? name + ": " : "") + message : name;
  if (!text) {
    try { text = String(error); } catch (_) { text = "Unreadable host error"; }
  }
  if (!details) return text;
  const fullFileName = part("fileName");
  const file = fullFileName.substring(Math.max(fullFileName.lastIndexOf("/"), fullFileName.lastIndexOf("\\")) + 1);
  const line = part("line") || part("lineNumber");
  if (file) text += " · " + file;
  if (line) text += " · line " + line;
  // Keep function names only. ExtendScript stacks can include argument values.
  let stack = part("stack");
  try { if (!stack && typeof $ !== "undefined") stack = String($.stack || ""); } catch (_) {}
  const frames = stack.split(/[\r\n]+/);
  for (let i = 0; i < frames.length && i < 10; i++) {
    const frame = /^\s*(?:at\s+)?([\w$.]+)\s*\(/.exec(frames[i]);
    if (frame) text += " > " + frame[1];
  }
  return text;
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
    call: () => T, decode: (value: T) => U, unused = false): U | null {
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
      let detail = "";
      try {
        if (label.indexOf("InterpolationType") >= 0) {
          detail = interpolation(result as KeyframeInterpolationType);
        } else if (typeof result === "object" && result !== null) {
          detail = JSON.stringify(result);
        } else {
          detail = String(result);
        }
      } catch (_) { detail = "(unprintable)"; }
      record.reads.push(prefix + "returned " + shape + " " + detail);
      return result;
    }
    if (unused) {
      record.reads.push(prefix + missing + " (unused)");
      return null;
    }
    problem = "returned " + missing;
  } catch (error) {
    problem = stage + " threw " + (label === "expression" ? "unreadable expression" : errorText(error));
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
      const speed = selectionRead("ease[0].speed", () => e.speed);
      check(valid(speed), "unexpected speed " + typeof speed);
      const influence = selectionRead("ease[0].influence", () => e.influence);
      check(valid(influence) && influence >= 0.1 && influence <= 100, "unexpected influence " + typeof influence);
      return { speed, influence };
    });
}

function flag(value: boolean) {
  check(typeof value === "boolean", "unexpected flag");
  return value;
}

function keyRead<T, U>(record: RecordSet, i: number, method: string, call: () => T, decode: (value: T) => U) {
  let side = "";
  if (method === "keyInInterpolationType") side = " in";
  else if (method === "keyOutInterpolationType") side = " out";
  const label = "K" + i + side + " · " + method + "(" + i + ")";
  return nativeRead(record, label, "Cannot read " + label, call, decode)!;
}

function state(record: RecordSet, index: number): State {
  const p = record.property;
  const type = (v: KeyframeInterpolationType) => {
    check(interpolation(v) !== "unknown", "unexpected interpolation");
    return v;
  };
  const incoming = keyRead(record, index, "keyInInterpolationType", () => p.keyInInterpolationType(index), type);
  const outgoing = keyRead(record, index, "keyOutInterpolationType", () => p.keyOutInterpolationType(index), type);
  supported(!keyRead(record, index, "keyTemporalAutoBezier", () => p.keyTemporalAutoBezier(index), flag) &&
    !keyRead(record, index, "keyTemporalContinuous", () => p.keyTemporalContinuous(index), flag),
    "Separate linked or automatic temporal handles first");
  return { index, incoming, outgoing, left: ease(record, index, true),
    right: ease(record, index, false) };
}

function getter<T>(record: RecordSet, name: string, call: () => T): T {
  return nativeRead(record, name, "Cannot read " + name, call, value => value)!;
}

function layerPosition(record: RecordSet): boolean {
  const layer = record.layer, p = record.property;
  const name = getter(record, "matchName", () => p.matchName);
  if (name === "ADBE Vector Position") {
    for (let d = getter(record, "propertyDepth", () => p.propertyDepth) - 1; d > 0; d--) {
      record.reads.push("propertyGroup(" + d + ") · " + field(() => p.propertyGroup(d).matchName));
    }
    throw "Shape group Position uses group coordinates. Select the layer's Transform > Position";
  }
  const type = nativeRead(record, "propertyValueType", "Cannot identify the property type",
    () => p.propertyValueType, typeName);
  if (name !== "ADBE Position") {
    supported(type === "OneD", "Select a scalar or the layer's Transform > Position");
    return false;
  }
  supported(getter(record, "propertyDepth", () => p.propertyDepth) === 2 &&
    nativeRead(record, "propertyGroup(1)", "Cannot verify the Position group",
    () => p.propertyGroup(1), group => {
      const matchName = group.matchName;
      check(typeof matchName === "string" && !!matchName, "unexpected matchName " + typeof matchName);
      return matchName;
    }) === "ADBE Transform Group",
    "Position must belong to the layer's own Transform group");
  const threeD = getter(record, "threeDLayer", () => (layer as AVLayer).threeDLayer);
  record.reads.push("threeDLayer = " + threeD);
  supported(threeD !== true, "3D layer Position is unsupported. Select a 2D layer");
  check(threeD === false, "Cannot verify that the Position layer is 2D");
  record.reads.push("isSeparationFollower = " + field(() => p.isSeparationFollower));
  supported(getter(record, "isSeparationLeader", () => p.isSeparationLeader) === true &&
    getter(record, "dimensionsSeparated", () => p.dimensionsSeparated) === false,
    "Combined Position required. Select a separate scalar axis or rejoin dimensions");
  supported(getter(record, "isSpatial", () => p.isSpatial) === true &&
    (type === "TwoD_SPATIAL" || type === "ThreeD_SPATIAL"), "Layer Position must have a spatial value type");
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
function readRoving(record: RecordSet, i: number) {
  return keyRead(record, i, "keyRoving", () => record.property.keyRoving(i), flag);
}

function readSample(record: RecordSet, i: number, spatial: boolean): Sample {
  const p = record.property;
  const time = keyRead(record, i, "keyTime", () => p.keyTime(i), t => {
    check(valid(t), "unexpected key time");
    return t;
  });
  const value = keyRead(record, i, "keyValue", () => p.keyValue(i), v => copyValue(v, spatial));
  const curvedIn = spatial && tangent(record, i, true);
  const curvedOut = spatial && tangent(record, i, false);
  const s = state(record, i);
  record.states.push(s);
  record.reads.push("K" + i + " at " + time + " s · " +
    (typeof value === "number" ? "1 component" : value.length + " components") +
    " · Temporal in/out = " + interpolation(s.incoming) + "/" + interpolation(s.outgoing) +
    (spatial ? " · roving = false" : ""));
  return { index: i, time, value,
    holdIn: s.incoming === KeyframeInterpolationType.HOLD,
    holdOut: s.outgoing === KeyframeInterpolationType.HOLD,
    curvedIn, curvedOut };
}

function readKeys(record: RecordSet): Sample[] {
  const p = record.property;
  const keys: Sample[] = [];
  supported(getter(record, "layer.locked", () => record.layer.locked) === false &&
    getter(record, "canVaryOverTime", () => p.canVaryOverTime) === true, "Locked or unkeyable");
  supported(nativeRead(record, "expression", "Cannot verify expression state",
    () => p.expression, text => {
      check(typeof text === "string", "unexpected expression state");
      return text === "";
    }) === true, "Existing or unreadable expression");
  const spatial = layerPosition(record);
  const bezier = nativeRead(record, "KeyframeInterpolationType.BEZIER", "Bezier unavailable",
    () => KeyframeInterpolationType.BEZIER, value => value)!;
  supported(nativeRead(record, "isInterpolationTypeValid(BEZIER)", "Cannot verify Bezier support",
    () => p.isInterpolationTypeValid(bezier), flag) === true, "Bezier unavailable");
  if (spatial) {
    for (let j = 1; j <= record.total; j++) {
      supported(!readRoving(record, j), "Roving keys");
    }
  }
  for (let k = 0; k < record.indices.length; k++) {
    const i = record.indices[k];
    check(valid(i) && i >= 1 && i <= record.total && Math.floor(i) === i, "Invalid key index");
    const sample = readSample(record, i, spatial);
    if (k > 0) {
      const previous = keys[k - 1];
      check(i > previous.index && sample.time > previous.time, "Invalid key order");
    }
    keys.push(sample);
  }
  return keys;
}

function selectionRead<T>(label: string, read: () => T, allowNull = false): T {
  try {
    const result = read();
    check(result !== undefined, "Missing " + label);
    if (!allowNull) check(result !== null, "Missing " + label);
    return result;
  } catch (error) {
    throw new Error("capture · " + label + " · " + errorText(error));
  }
}

// Compare native targets by IDs and an indexed property path instead of assuming
// that separate reads preserve the same JavaScript wrapper references.
function stableId(value: unknown, label: string): number | null {
  if (value === undefined) return null;
  check(typeof value === "number" && valid(value) && Math.floor(value) === value,
    "Cannot read stable " + label);
  return value as number;
}
export function targetIdentity(comp: CompItem, layer: Layer, property: Property): string | null {
  const compId = stableId(comp.id, "composition ID");
  const layerId = stableId(layer.id, "layer ID");
  // Layer.id was added in AE 22. Older hosts retain the conservative handle check.
  if (compId === null || layerId === null) return null;
  const depth = property.propertyDepth;
  check(valid(depth) && depth >= 1 && Math.floor(depth) === depth, "Invalid property depth");
  const path: [number, string][] = [];
  for (let d = depth - 1; d >= 0; d--) {
    const node = d ? property.propertyGroup(d) : property;
    const index = node.propertyIndex;
    const name = node.matchName;
    check(valid(index) && index >= 1 && Math.floor(index) === index &&
      typeof name === "string" && name !== "", "Cannot read indexed property identity");
    path.push([index, name]);
  }
  return JSON.stringify([compId, layerId, path]);
}

function capture(): Snapshot {
  const comp = selectionRead("activeItem", () => app.project.activeItem);
  if (!(comp instanceof CompItem)) throw new Error("Open a composition first");
  const compId = selectionRead("composition ID", () => stableId(comp.id, "composition ID"), true);
  const records: RecordSet[] = [];
  const targets: Target[] = [];
  const layers = selectionRead("selectedLayers", () => comp.selectedLayers);
  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    const props = selectionRead("selectedProperties", () => layer.selectedProperties);
    for (let j = 0; j < props.length; j++) {
      const p = props[j] as Property;
      if (selectionRead("propertyType", () => p.propertyType) !== PropertyType.PROPERTY) continue;
      const indices = selectionRead("selectedKeys", () => p.selectedKeys.slice(0).sort((a, b) => a - b));
      const total = selectionRead("numKeys", () => p.numKeys);
      check(valid(total) && total >= indices.length && Math.floor(total) === total, "Invalid numKeys");
      const record: RecordSet = { layer, property: p, indices, total, states: [], geometry: [],
        reads: ["Selected keys = " + indices.length + " of " + total], failed: false,
        identity: selectionRead("target identity", () => targetIdentity(comp, layer, p), true) };
      const target: Target = { label: field(() => layer.name) + " / " + field(() => p.name),
        keys: [], count: indices.length, refusal: "" };
      if (indices.length) {
        try { target.keys = readKeys(record); }
        catch (e) {
          const reason = errorText(e, false);
          target.refusal = reason.replace(/^Error:\s*/, "");
          if (record.failed || typeof e !== "string") target.readFailed = true;
          if (!record.failed) record.reads.push("readKeys · " + errorText(e));
        }
      }
      records.push(record);
      targets.push(target);
    }
  }
  return { comp, compId, records, targets };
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
  return "unknown";
}

function interpolation(type: KeyframeInterpolationType): string {
  if (type === KeyframeInterpolationType.BEZIER) return "BEZIER";
  if (type === KeyframeInterpolationType.LINEAR) return "LINEAR";
  if (type === KeyframeInterpolationType.HOLD) return "HOLD";
  return "unknown";
}

function describe(record: RecordSet): string {
  return field(() => record.layer.name) + " [" + field(() => record.layer.matchName) + "] / " +
    field(() => record.property.name) + "\n" + record.reads.join("\n");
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

function scopeDifference(a: Snapshot, b: Snapshot): string {
  if (a.compId !== null || b.compId !== null) {
    if (a.compId !== b.compId) return "composition identity differs";
    if (stableId(a.comp.id, "composition ID") !== a.compId) return "original composition changed";
  } else if (a.comp !== b.comp) return "composition handle differs; stable ID unavailable";
  if (a.records.length !== b.records.length) return "property count differs";
  for (let i = 0; i < a.records.length; i++) {
    const x = a.records[i], y = b.records[i];
    if (x.identity !== null || y.identity !== null) {
      if (x.identity !== y.identity) return "target identity differs at property " + (i + 1);
      // Re-read the retained handle's path: a removed or moved target must not
      // silently resolve to another property now occupying its old index.
      if (targetIdentity(a.comp, x.layer, x.property) !== x.identity)
        return "original target changed at property " + (i + 1);
    } else if (x.layer !== y.layer || x.property !== y.property) {
      return "target handle differs; stable ID unavailable";
    }
    if (x.total !== y.total) return "keyframe count differs";
    if (x.indices.join(",") !== y.indices.join(",")) return "selected key indices differ";
    if (x.geometry.join("|") !== y.geometry.join("|")) return "spatial tangents differ";
  }
  if (JSON.stringify(a.targets) !== JSON.stringify(b.targets)) return "key data or eligibility differs";
  return "";
}
function sameScope(a: Snapshot, b: Snapshot): boolean {
  return scopeDifference(a, b) === "";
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
  // Ease setters can promote both sides. Reassert the snapshot's independent handles.
  if (p.keyInInterpolationType(s.index) !== s.incoming || p.keyOutInterpolationType(s.index) !== s.outgoing) {
    p.setInterpolationTypeAtKey(s.index, s.incoming, s.outgoing);
  }
  if (p.keyTemporalAutoBezier(s.index)) p.setTemporalAutoBezierAtKey(s.index, false);
  if (p.keyTemporalContinuous(s.index)) p.setTemporalContinuousAtKey(s.index, false);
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
  const actual = state(record, s.index);
  const prefix = "Temporal readback mismatch at K" + s.index;
  check(actual.incoming === s.incoming && close(actual.left, s.left), prefix + " incoming");
  check(actual.outgoing === s.outgoing && close(actual.right, s.right), prefix + " outgoing");
}

export function applyEasing(curve: Bezier, mode: Mode, ticket: number): ApplyEasingResult {
  const previous = inspected;
  inspected = null;
  const changed = (reason: string): ApplyEasingResult => ({ applied: 0,
    message: "Selection changed (" + reason + "). Refresh and review before applying." });
  if (!previous) return changed("inspection missing or already consumed");
  if (ticket !== serial) return changed("inspection ticket superseded");
  for (let i = 0; i < previous.targets.length; i++) {
    if (previous.targets[i].readFailed) return { applied: 0, message: previous.targets[i].refusal };
  }
  const edits: Edit[] = [];
  let skipped = "";
  let current: Snapshot;
  try {
    current = capture();
    const difference = scopeDifference(previous, current);
    if (difference) {
      for (let i = 0; i < current.records.length; i++) {
        if (current.records[i].failed) return { applied: 0, message: current.targets[i].refusal };
      }
      return changed(difference);
    }
    for (let i = 0; i < current.records.length; i++) {
      const before = previous.records[i].states, now = current.records[i].states;
      if (before.length !== now.length) return changed("temporal state count differs");
      for (let k = 0; k < now.length; k++) {
        if (!matches(now[k], before[k])) return changed("temporal settings differ at K" + now[k].index);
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
    return { applied: 0, message: "Unable to plan. " + errorText(e) };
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
    return { applied: 0, message: (restored ? "Restored temporal settings. " : "Possible partial edit. Use Undo. ") + errorText(error) };
  } finally {
    app.endUndoGroup();
  }
}
