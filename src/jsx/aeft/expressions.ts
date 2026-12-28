/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-07-20
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { classifyArrivals, magnitude, subtractValues } from "../../shared/arrival";
import type { ArrivalSample } from "../../shared/arrival";
import { DYNAMICS_PRESETS } from "../../shared/dynamics";
import { classify, compose, dynamicsStage, edit } from "../../shared/expression-composer";
import type { Composer, DynamicsStage, StageEdit } from "../../shared/expression-composer";
import { loopTypeLabel } from "../../shared/loop";
import { findPenner, pennerSpeedRatio, straightHandle } from "../../shared/penner";
import type { PennerId } from "../../shared/penner";
import { readExpression, clearExpression, matches, restore, verify } from "./expression-write";
import type { ExpressionState } from "./expression-write";

export interface ExpressionResult {
  applied: number;
  message: string;
}

interface Target {
  p: Property;
  name: string;
  layer: Layer;
}

interface Plan {
  target: Target;
  before: ExpressionState;
  next: string;
  samples: number[];
  width: number;
}

const noComp = "Open a composition first.";
const noSelection = "Select one or more animated properties first.";

function selected(comp: CompItem, failures: string[]): Target[] {
  const targets: Target[] = [];
  const layers = comp.selectedLayers;
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    let props: PropertyBase[];
    try {
      props = layer.selectedProperties;
    } catch (error) {
      failures.push("Unreadable property selection on " + layer.name);
      continue;
    }
    for (let j = 0; j < props.length; j++) {
      const p = props[j] as Property;
      let name = layer.name + " / ";
      try {
        name += p.name + " [" + p.matchName + "]";
        if (p.propertyType === PropertyType.PROPERTY) targets.push({ p, layer, name });
      } catch (error) {
        failures.push("Unreadable property " + name + " (selection " + (j + 1) + ")");
      }
    }
  }
  return targets;
}

function ownership(before: ExpressionState | null): Composer {
  const result = classify(before ? before.text : null);
  if (result.kind === "external") throw new Error("External expression preserved");
  if (result.kind === "modified") throw new Error("Invalid, modified or ambiguous H-Toolbelt expression refused");
  if ("config" in result) return result.config;
  throw new Error("Could not read expression state");
}

function dynamicsLabel(d: DynamicsStage): string {
  for (let i = 0; i < DYNAMICS_PRESETS.length; i++) {
    const p = DYNAMICS_PRESETS[i];
    if (p.kind === d.kind && p.amplitude === d.amplitude && p.frequency === d.frequency && p.decay === d.decay) {
      return p.label;
    }
  }
  return [d.kind, d.amplitude, d.frequency, d.decay].join(" ");
}

function describe(c: Composer): string {
  const l = c.loop;
  const stages: string[] = [];
  if (c.penner) stages.push("Penner (" + findPenner(c.penner)!.label + ")");
  if (c.dynamics) stages.push("Dynamics (" + dynamicsLabel(c.dynamics) + ")");
  if (l) stages.push("Loop (" + loopTypeLabel(l.type) + " " + l.dir +
    (l.type === "continue" ? "" : ", keys " + l.count) + ")");
  return stages.join(" + ") || "No managed stage";
}

export function inspectComposer(): string {
  const comp = app.project.activeItem;
  if (!(comp instanceof CompItem)) return noComp;
  const states: string[] = [];
  const targets = selected(comp, states);
  if (!targets.length) return states.join("; ") || noSelection;
  let mixed = false;
  for (let i = 0; i < targets.length; i++) {
    const before = readExpression(targets[i].p);
    let state: string;
    try {
      state = describe(ownership(before)) + (before && before.text && !before.enabled ? " (disabled)" : "");
    } catch (error) {
      state = String(error);
    }
    if (states.length && state !== states[0]) mixed = true;
    states.push(state);
  }
  return mixed ? "Mixed selection: " + states.join("; ") : states[0];
}

function finite(n: unknown): n is number {
  return typeof n === "number" && isFinite(n);
}

function sample(p: Property, time: number, pre: boolean, width: number): number | number[] {
  return numeric(p.valueAtTime(time, pre), width);
}

function numeric(v: unknown, width: number): number | number[] {
  if (finite(v) && width === 1) return v;
  if (v instanceof Array && (v.length === 2 || v.length === 3) && (!width || width === v.length)) {
    for (let i = 0; i < v.length; i++) {
      if (!finite(v[i])) throw new Error("Nonfinite component");
    }
    return v;
  }
  throw new Error("Invalid numeric sample");
}

function checkInterpolation(type: KeyframeInterpolationType): void {
  if (type === KeyframeInterpolationType.HOLD) throw new Error("Penner cannot replace Hold intervals");
  if (type !== KeyframeInterpolationType.LINEAR && type !== KeyframeInterpolationType.BEZIER) {
    throw new Error("Unreadable interpolation for Penner");
  }
}

function checkSpatial(target: Target, i: number, displacement: number[]): void {
  const p = target.p;
  if (p.matchName !== "ADBE Position" || p.isSpatial !== true) throw new Error("Penner requires spatial Position");
  const threeD = (target.layer as AVLayer).threeDLayer;
  if (typeof threeD !== "boolean" || (threeD && displacement.length !== 3)) throw new Error("Unreadable Position dimensions");
  if (!threeD && displacement.length === 3 && displacement[2] !== 0) throw new Error("2D Position requires constant Z");
  for (let k = i === 2 ? 1 : i; k <= i; k++) {
    if (p.keyRoving(k) !== false) throw new Error("Roving or unreadable Position key");
    if (p.keySpatialAutoBezier(k) !== false) throw new Error("Automatic or unreadable spatial path");
  }
  const outgoing = p.keyOutSpatialTangent(i-1);
  const incoming = p.keyInSpatialTangent(i);
  if (!straightHandle(outgoing, displacement, 1) || !straightHandle(incoming, displacement, -1) ||
      (threeD && (outgoing.length !== 3 || incoming.length !== 3))) {
    throw new Error("Curved or unreadable Position path");
  }
}

function prepare(target: Target, change: StageEdit, frame: number, warnings: string[]): Plan | null {
  const p = target.p;
  if (target.layer.locked !== false) throw new Error("Locked or unreadable layer");
  if (p.canSetExpression !== true) throw new Error("Property does not accept expressions");
  const before = readExpression(p);
  if (!before) throw new Error("Could not read expression state");
  const original = ownership(before);
  if (!change.value && !original[change.stage]) return null;
  const config = edit(original, change);
  const next = compose(config);
  const vt = p.propertyValueType;
  if (vt === undefined || vt === null) throw new Error("Unreadable property type");
  const spatial = vt === PropertyValueType.TwoD_SPATIAL || vt === PropertyValueType.ThreeD_SPATIAL;
  if (!spatial && vt !== PropertyValueType.OneD && vt !== PropertyValueType.TwoD && vt !== PropertyValueType.ThreeD) {
    throw new Error("Unsupported property type");
  }
  // Native ExtendScript returned 2 for OneD with chained conditionals.
  let width = 3;
  if (spatial) {
    width = 0;
  } else if (vt === PropertyValueType.OneD) {
    width = 1;
  } else if (vt === PropertyValueType.TwoD) {
    width = 2;
  }
  if (!next) return { target, before, next, width, samples: [] };
  const count = p.numKeys;
  if (!finite(count) || count < 2 || Math.floor(count) !== count) throw new Error("Needs 2+ keyframes");
  const delta = frame / 10;
  if (!finite(frame) || delta <= 0) throw new Error("Invalid frame duration");
  const arrivals: ArrivalSample[] = [];
  const samples: number[] = [];
  const continuation = config.loop && config.loop.type === "continue" ? config.loop.dir : null;
  let first: number;
  let last: number;
  let easedEnd = false;
  try {
    first = p.keyTime(1);
    if (!finite(first)) throw new Error("Invalid key data");
    last = first;
    let previous = config.penner ? numeric(p.keyValue(1), width) : sample(p, first, true, width);
    if (!width && previous instanceof Array) width = previous.length;
    for (let i = 2; i <= count; i++) {
      const t = p.keyTime(i);
      if (!finite(t) || t <= last) throw new Error("Invalid key data");
      const current = config.penner ? numeric(p.keyValue(i), width) : sample(p, t, true, width);
      const displacement = subtractValues(current, previous);
      const segmentSpeed = magnitude(displacement) / (t - last);
      if (config.penner) {
        checkInterpolation(p.keyOutInterpolationType(i-1));
        checkInterpolation(p.keyInInterpolationType(i));
        if (!finite(segmentSpeed)) throw new Error("Invalid Penner interval");
        if (spatial) checkSpatial(target, i, displacement as number[]);
        if (i === 2 || i === count) samples.push(last + (t - last) * 0.75);
      }
      const measure = (a: number, b: number): ArrivalSample => {
        const speed = magnitude(subtractValues(sample(p, b, true, width), sample(p, a, true, width))) / delta;
        if (!finite(segmentSpeed) || !finite(speed)) throw new Error("Invalid key data");
        return { arrivalSpeed: speed, segmentSpeed };
      };
      const edge = (continuation === "in" && i === 2) || (continuation === "out" && i === count);
      if (edge && t - last <= 2 * delta) throw new Error("Insufficient span for Continue");
      if (edge && config.penner) {
        const ratio = pennerSpeedRatio(config.penner, delta / (t - last), continuation === "out");
        if (classifyArrivals([{ arrivalSpeed: ratio * segmentSpeed, segmentSpeed }]).eased) {
          throw new Error("Penner endpoint needs speed for Continue");
        }
      }
      const nativeEnd = edge && !config.penner && continuation === "out";
      if (config.dynamics || nativeEnd) {
        const arrival = measure(t - 2 * delta, t - delta);
        if (config.dynamics) arrivals.push(arrival);
        if (nativeEnd) easedEnd = !!classifyArrivals([arrival]).eased;
      }
      if (!config.penner && continuation === "in" && i === 2) {
        easedEnd = !!classifyArrivals([measure(first + delta, first + 2 * delta)]).eased;
      }
      previous = current;
      last = t;
    }
  } catch (error) {
    throw new Error("Could not read keyframe values: " + String(error));
  }
  if (easedEnd) throw new Error((continuation === "in" ? "First" : "Last") +
    " keyframe is eased " + String.fromCharCode(0x2014) + " Continue needs speed (make it Linear)");
  const report = classifyArrivals(arrivals);
  if (report.eased && report.eased === report.total) {
    throw new Error("Arrival is eased " + String.fromCharCode(0x2014) + " needs Linear or an In curve into the keyframe");
  }
  if (report.eased) warnings.push(target.name + " (" + report.eased + " of " + report.total + " arrivals eased)");
  samples.push(first, (first + last) / 2, last, last + frame, first - frame);
  return { target, before, next, width, samples };
}

export function changeStage(label: string, change: StageEdit): ExpressionResult {
  const comp = app.project.activeItem;
  if (!(comp instanceof CompItem)) return { applied: 0, message: noComp };
  const plans: Plan[] = [];
  const notes: string[] = [];
  const targets = selected(comp, notes);
  if (!targets.length) return { applied: 0, message: notes.join("; ") || noSelection };
  for (let i = 0; i < targets.length; i++) {
    try {
      const plan = prepare(targets[i], change, comp.frameDuration, notes);
      if (plan) plans.push(plan);
    } catch (error) {
      notes.push("Skipped " + String(error) + " (" + targets[i].name + ")");
    }
  }
  if (!plans.length) return { applied: 0, message: notes.join("; ") || "Stage already absent." };
  let attempted = 0;
  let current = "";
  app.beginUndoGroup("H-Toolbelt: " + label);
  try {
    for (let i = 0; i < plans.length; i++) {
      const plan = plans[i];
      current = plan.target.name;
      const p = plan.target.p;
      if (!matches(p, plan.before)) throw new Error("Expression changed or unreadable");
      attempted++;
      p.expression = plan.next;
      verify(p, plan.next);
      for (let j = 0; j < plan.samples.length; j++) {
        sample(p, plan.samples[j], false, plan.width);
        if (p.expressionError !== "") throw new Error("Expression evaluation failed");
      }
      verify(p, plan.next);
    }
  } catch (error) {
    const failed: string[] = [];
    for (let i = attempted - 1; i >= 0; i--) {
      const plan = plans[i];
      if (!restore(plan.target.p, plan.before)) failed.push(plan.target.name);
    }
    notes.unshift(current + " failed: " + String(error));
    notes.unshift(failed.length ? "Possible partial edit. Use Undo: " + failed.join(", ") : "Batch rolled back.");
    return { applied: 0, message: notes.join("; ") };
  } finally {
    app.endUndoGroup();
  }
  notes.unshift(label + " (" + plans.length + ")");
  return { applied: plans.length, message: notes.join("; ") };
}

export function applyExpression(kind: string, amplitude: number, frequency: number, decay: number): ExpressionResult {
  const p = dynamicsStage(kind, amplitude, frequency, decay);
  if (!p) return { applied: 0, message: "Unknown effect or invalid parameters: " + kind };
  return changeStage("Apply " + dynamicsLabel(p), { stage: "dynamics", value: p });
}

export function removeDynamics(): ExpressionResult {
  return changeStage("Remove Dynamics", { stage: "dynamics", value: null });
}

export function applyPenner(id: PennerId): ExpressionResult {
  const preset = findPenner(id);
  if (!preset) return { applied: 0, message: "Unknown Penner preset" };
  return changeStage("Apply Penner " + preset.label, { stage: "penner", value: preset.id });
}

export function removePenner(): ExpressionResult {
  return changeStage("Remove Penner", { stage: "penner", value: null });
}

export function clearExpressions(): ExpressionResult {
  const comp = app.project.activeItem;
  if (!(comp instanceof CompItem)) return { applied: 0, message: noComp };
  const failures: string[] = [];
  const targets = selected(comp, failures);
  if (!targets.length) return { applied: 0, message: failures.join("; ") || "Select one or more properties first." };
  let cleared = 0;
  app.beginUndoGroup("H-Toolbelt: Clear all expressions");
  try {
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      try {
        if (!target.p.canSetExpression) continue;
        const before = readExpression(target.p);
        if (before && !before.text) continue;
        const failure = before ? clearExpression(target.p, before) : "Could not read expression";
        if (failure) failures.push(target.name + ": " + failure);
        else cleared++;
      } catch (error) {
        failures.push(target.name + ": " + String(error));
      }
    }
  } finally {
    app.endUndoGroup();
  }
  if (!cleared && !failures.length) return { applied: 0, message: "No expressions to clear in the selection." };
  return { applied: cleared, message: "Cleared " + cleared + " expression" + (cleared === 1 ? "" : "s") +
    (failures.length ? ". " + failures.join("; ") : "") };
}
