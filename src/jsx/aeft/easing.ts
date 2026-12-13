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
  left: EaseSide;
  right: EaseSide;
}
interface RecordSet {
  layer: Layer;
  property: Property;
  indices: number[];
  total: number;
  states: State[];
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
function side(e: KeyframeEase): EaseSide {
  check(valid(e.speed) && valid(e.influence) && e.influence >= 0.1 && e.influence <= 100, "Invalid ease");
  return { speed: e.speed, influence: e.influence };
}
function state(p: Property, index: number): State {
  const incoming = p.keyInInterpolationType(index);
  const outgoing = p.keyOutInterpolationType(index);
  const known = (v: KeyframeInterpolationType) => v === KeyframeInterpolationType.BEZIER ||
    v === KeyframeInterpolationType.LINEAR || v === KeyframeInterpolationType.HOLD;
  check(known(incoming) && known(outgoing), "Invalid interpolation");
  check(p.keyTemporalAutoBezier(index) === false && p.keyTemporalContinuous(index) === false,
    "Separate linked or automatic temporal handles first");
  return { index, incoming, outgoing, left: side(p.keyInTemporalEase(index)[0]),
    right: side(p.keyOutTemporalEase(index)[0]) };
}
function nonzero(v: number[]) {
  check(v.length >= 2 && valid(v[0]) && valid(v[1]), "Unreadable tangent");
  return v[0] !== 0 || v[1] !== 0;
}
function readKeys(record: RecordSet): Sample[] {
  const p = record.property;
  const keys: Sample[] = [];
  check(!record.layer.locked && p.canVaryOverTime, "Locked or unkeyable");
  check(readExpression(p) === "", "Existing or unreadable expression");
  const spatial = p.propertyValueType === PropertyValueType.TwoD_SPATIAL && p.matchName === "ADBE Position";
  check(spatial || p.propertyValueType === PropertyValueType.OneD, "Requires a scalar or 2D Position");
  check(p.isInterpolationTypeValid(KeyframeInterpolationType.BEZIER), "Bezier unavailable");
  if (spatial) {
    for (let j = 1; j <= record.total; j++) check(p.keyRoving(j) === false, "Roving keys");
  }
  for (let k = 0; k < record.indices.length; k++) {
    const i = record.indices[k];
    const time = p.keyTime(i);
    check(valid(i) && i >= 1 && i <= record.total && Math.floor(i) === i &&
      valid(time) && (!k || (i > keys[k - 1].index && time > keys[k - 1].time)), "Invalid key order");
    const value = p.keyValue(i) as unknown as Sample["value"];
    check(spatial ? value instanceof Array && value.length === 2 && valid(value[0]) && valid(value[1])
      : typeof value === "number" && valid(value), "Invalid value");
    const s = state(p, i);
    record.states.push(s);
    keys.push({ index: i, time, value: typeof value === "number" ? value : [value[0], value[1]],
      holdIn: s.incoming === KeyframeInterpolationType.HOLD,
      holdOut: s.outgoing === KeyframeInterpolationType.HOLD,
      curvedIn: spatial && nonzero(p.keyInSpatialTangent(i)),
      curvedOut: spatial && nonzero(p.keyOutSpatialTangent(i)) });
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
      const record = { layer, property: p, indices, total: p.numKeys, states: [] };
      const target: Target = { label: layer.name + " / " + p.name, keys: [], count: indices.length, refusal: "" };
      if (indices.length) {
        try { target.keys = readKeys(record); }
        catch (e) { target.refusal = String(e); }
      }
      records.push(record);
      targets.push(target);
    }
  }
  return { comp, records, targets };
}

// Keep host objects on the host. A ticket authorizes only this exact read.
let serial = 0;
let inspected: Snapshot | null = null;
export function inspectEasing(): Inspection {
  inspected = null;
  inspected = capture();
  return { ticket: ++serial, targets: inspected.targets };
}

function sameScope(a: Snapshot, b: Snapshot): boolean {
  if (a.comp !== b.comp || JSON.stringify(a.targets) !== JSON.stringify(b.targets)) return false;
  for (let i = 0; i < a.records.length; i++) {
    const x = a.records[i], y = b.records[i];
    if (x.layer !== y.layer || x.property !== y.property || x.total !== y.total ||
        x.indices.join(",") !== y.indices.join(",")) return false;
  }
  return true;
}
interface Edit {
  p: Property;
  before: State;
  after: State;
}
function write(p: Property, s: State) {
  p.setInterpolationTypeAtKey(s.index, s.incoming, s.outgoing);
  p.setTemporalEaseAtKey(s.index, [new KeyframeEase(s.left.speed, s.left.influence)],
    [new KeyframeEase(s.right.speed, s.right.influence)]);
}
function close(a: EaseSide, b: EaseSide) {
  return Math.abs(a.speed - b.speed) <= 0.00001 * Math.max(1, Math.abs(b.speed)) &&
    Math.abs(a.influence - b.influence) <= 0.0001;
}
function verify(p: Property, s: State) {
  const actual = state(p, s.index);
  check(actual.incoming === s.incoming && actual.outgoing === s.outgoing &&
    close(actual.left, s.left) && close(actual.right, s.right), "Temporal readback mismatch");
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
    if (!sameScope(previous, current)) return changed;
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
        edits.push({ p: record.property, before, after });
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
      write(edit.p, edit.after);
    }
    for (let i = 0; i < edits.length; i++) verify(edits[i].p, edits[i].after);
    check(sameScope(current, capture()), "Key data changed");
    return { applied: edits.length, message: "Applied to " + edits.length + " keyframes." + skipped };
  } catch (error) {
    let restored = true;
    for (let i = attempted - 1; i >= 0; i--) {
      try { write(edits[i].p, edits[i].before); }
      catch (e) { restored = false; }
    }
    try {
      for (let i = 0; i < attempted; i++) verify(edits[i].p, edits[i].before);
      if (!sameScope(current, capture())) restored = false;
    } catch (e) { restored = false; }
    return { applied: 0, message: (restored ? "Restored temporal settings. " : "Possible partial edit. Use Undo. ") + String(error) };
  } finally {
    app.endUndoGroup();
  }
}
