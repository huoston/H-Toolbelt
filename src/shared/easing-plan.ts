/**
 * H-Toolbelt — temporal plans for consecutive keys.
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { bezierToTemporalEase } from "./easing";
import type { Bezier, EasePair } from "./easing";

export type Mode = "each" | "pass";
export interface Sample {
  index: number;
  time: number;
  value: number | [number, number] | [number, number, number];
  holdIn: boolean;
  holdOut: boolean;
  curvedIn: boolean;
  curvedOut: boolean;
}
export interface Target {
  label: string;
  count: number;
  refusal: string;
  readFailed?: boolean;
  keys: Sample[];
}
export interface Inspection {
  ticket: number;
  targets: Target[];
  diagnostics: string[];
}
interface Segment {
  start: Sample;
  end: Sample;
  delta: number;
  dx: number;
  dy: number;
  rate: number;
  ease: EasePair;
}
export interface Run {
  target: number;
  segments: Segment[];
}
export interface Plan {
  runs: Run[];
  skipped: string[];
  groups: number;
  keys: number;
  segments: number;
  stops: number;
}

function finite(n: number) {
  return typeof n === "number" && isFinite(n);
}

function segment(a: Sample, b: Sample, curve: Bezier): Segment {
  if (a.holdOut || b.holdIn) throw new Error("HOLD boundary");
  if (a.curvedOut || b.curvedIn) throw new Error("Requires linear spatial tangents");
  let dx: number, dy = 0, delta: number;
  if (typeof a.value === "number" && typeof b.value === "number") {
    dx = delta = b.value - a.value;
  } else if (a.value instanceof Array && b.value instanceof Array) {
    if (a.value.length !== b.value.length) throw new Error("Position component count changed");
    if (a.value.length === 3 && (!finite(a.value[2]) || a.value[2] !== b.value[2])) {
      throw new Error("Position changes in Z. Only constant depth is supported");
    }
    dx = b.value[0] - a.value[0];
    dy = b.value[1] - a.value[1];
    delta = Math.sqrt(dx * dx + dy * dy);
  } else throw new Error("Mismatched values");
  const dt = b.time - a.time;
  const rate = delta / dt;
  if (!finite(dt) || dt <= 0 || !finite(rate)) throw new Error("Invalid time or rate");
  const ease = bezierToTemporalEase(curve, dt, delta);
  // Below AE's minimum influence, retain the requested value control
  // using the actual time handle. A vertical tangent cannot be encoded.
  if (curve[0] < .001) ease.out.speed = curve[1] / .001 * rate;
  if (curve[2] > .999) ease.in.speed = (1 - curve[3]) / .001 * rate;
  // The linear preset has coincident endpoint handles and limiting slope one.
  if (curve[0] === 0 && curve[1] === 0 && curve[2] === 1 && curve[3] === 1) {
    ease.out.speed = ease.in.speed = rate;
  }
  if (!finite(ease.in.speed) || !finite(ease.out.speed)) throw new Error("Invalid speed");
  return { start: a, end: b, delta, dx, dy, rate, ease };
}

function continuous(segments: Segment[]) {
  // One-third handles make time affine. Limit each endpoint to 1.5
  // times its secant so the two value controls cannot cross.
  let stops = 0;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const limit = Math.abs(s.rate) * 1.5;
    if (!finite(limit)) throw new Error("Rate out of range");
    s.ease.out.influence = s.ease.in.influence = 100 / 3;
    s.ease.in.speed = Math.max(-limit, Math.min(limit, s.ease.in.speed));
    if (!i) {
      s.ease.out.speed = Math.max(-limit, Math.min(limit, s.ease.out.speed));
      continue;
    }
    const p = segments[i - 1];
    const forward = p.dx * s.dy === p.dy * s.dx && p.dx * s.dx + p.dy * s.dy > 0;
    const lo = Math.min(Math.abs(p.rate), Math.abs(s.rate));
    const hi = Math.max(Math.abs(p.rate), Math.abs(s.rate));
    const magnitude = forward && lo ? lo * Math.min(1.5, 2 / (1 + lo / hi)) : 0;
    p.ease.in.speed = s.ease.out.speed = s.rate < 0 ? -magnitude : magnitude;
    if (!magnitude) stops++;
  }
  return stops;
}

export function planEasing(targets: Target[], curve: Bezier, mode: Mode): Plan {
  if (mode !== "each" && mode !== "pass") throw new Error("Invalid mode");
  if (!curve || curve.length !== 4) throw new Error("Invalid curve");
  for (let c = 0; c < 4; c++) {
    if (!finite(curve[c]) || curve[c] < 0 || curve[c] > 1) throw new Error("Invalid control");
  }
  const plan: Plan = { runs: [], skipped: [], groups: 0, keys: 0, segments: 0, stops: 0 };
  for (let t = 0; t < targets.length; t++) {
    plan.keys += targets[t].count;
    if (targets[t].readFailed) plan.skipped.push(targets[t].label + " · " + targets[t].refusal);
  }
  if (plan.skipped.length) return plan;
  for (let t = 0; t < targets.length; t++) {
    const target = targets[t];
    const keys = target.keys;
    if (target.refusal || !keys.length) {
      plan.skipped.push(target.label + " · " + (target.refusal || "Select keyframes"));
      continue;
    }
    for (let i = 0; i < keys.length;) {
      const first = i++;
      while (i < keys.length && keys[i].index === keys[i - 1].index + 1) i++;
      plan.groups++;
      try {
        if (i - first === 1) throw new Error("Isolated key");
        const segments: Segment[] = [];
        for (let k = first + 1; k < i; k++) segments.push(segment(keys[k - 1], keys[k], curve));
        if (mode === "pass") {
          if (segments.length < 2) throw new Error("Pass through needs 3 consecutive keys");
          plan.stops += continuous(segments);
        }
        plan.segments += segments.length;
        plan.runs.push({ target: t, segments });
      } catch (error) {
        plan.skipped.push(target.label + " K" + keys[first].index + " · " + String(error).replace(/^Error:\s*/, ""));
      }
    }
  }
  return plan;
}
