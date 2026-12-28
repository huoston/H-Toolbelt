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

export type PennerFamily = "back" | "elastic" | "bounce";
export type PennerDirection = "in" | "out" | "in-out";
export type PennerId = `${PennerFamily}-${PennerDirection}`;

export interface PennerPreset {
  id: PennerId;
  family: PennerFamily;
  direction: PennerDirection;
  label: string;
  hint: string;
}

function preset(family: PennerFamily, direction: PennerDirection, label: string, hint: string): PennerPreset {
  return { id: `${family}-${direction}`, family, direction, label, hint };
}

export const PENNER_PRESETS = [
  preset("back", "in", "Back In", "Pull back before moving forward."),
  preset("back", "out", "Back Out", "Pass the target and settle back."),
  preset("back", "in-out", "Back In-Out", "Pull back and overshoot the target."),
  preset("elastic", "in", "Elastic In", "Swing wider before taking off."),
  preset("elastic", "out", "Elastic Out", "Oscillate around the target."),
  preset("elastic", "in-out", "Elastic In-Out", "Oscillate at both ends."),
  preset("bounce", "in", "Bounce In", "Build up in rising bounces."),
  preset("bounce", "out", "Bounce Out", "Land in shrinking bounces."),
  preset("bounce", "in-out", "Bounce In-Out", "Bounce away and land in bounces."),
];

export function findPenner(id: string): PennerPreset | null {
  for (let i = 0; i < PENNER_PRESETS.length; i++) {
    if (PENNER_PRESETS[i].id === id) return PENNER_PRESETS[i];
  }
  return null;
}

// Reflect the Out curve for In. In-Out uses two half-height curves.
function outward(p: PennerPreset, x: number): number {
  const both = p.direction === "in-out";
  if (p.family === "back") {
    const s = both ? 1.70158 * 1.525 : 1.70158;
    return 1 + (1 - x) * (1 - x) * ((s + 1) * x - 1);
  }
  if (p.family === "elastic") {
    const period = both ? 0.45 : 0.3;
    return 1 - Math.pow(2, -10 * x) * Math.cos(2 * Math.PI * x / period);
  }
  // In units of 1/11 the four parabolas have centers 0, 6, 9 and 10.5.
  const t = 11 * x;
  if (t < 4) return t * t / 16;
  if (t < 8) return 0.75 + (t - 6) * (t - 6) / 16;
  if (t < 10) return 0.9375 + (t - 9) * (t - 9) / 16;
  return 0.984375 + (t - 10.5) * (t - 10.5) / 16;
}

export function penner(id: PennerId, u: number): number {
  const p = findPenner(id);
  if (!p || typeof u !== "number" || !isFinite(u) || u < 0 || u > 1) throw new Error("Invalid Penner sample");
  if (u === 0 || u === 1) return u;
  if (p.direction === "out") return outward(p, u);
  if (p.direction === "in") return 1 - outward(p, 1 - u);
  if (u < 0.5) return (1 - outward(p, 1 - 2 * u)) / 2;
  return (1 + outward(p, 2 * u - 1)) / 2;
}

export function pennerSpeedRatio(id: PennerId, step: number, out: boolean): number {
  const near = out ? 1 - step : step;
  const far = out ? 1 - 2 * step : 2 * step;
  return Math.abs(penner(id, near) - penner(id, far)) / step;
}

// A handle on the segment cannot bend the path or run past an endpoint.
export function straightHandle(handle: number[], displacement: number[], sign: number): boolean {
  if (!(handle instanceof Array) || (handle.length !== 2 && handle.length !== 3)) return false;
  let axis = 0;
  for (let i = 1; i < displacement.length; i++) {
    if (Math.abs(displacement[i]) > Math.abs(displacement[axis])) axis = i;
  }
  const length = displacement[axis];
  const fraction = length === 0 ? 0 : sign * handle[axis] / length;
  if (!isFinite(fraction) || fraction < 0 || fraction > 1) return false;
  for (let i = 0; i < Math.max(handle.length, displacement.length); i++) {
    const h = i < handle.length ? handle[i] : 0;
    const d = i < displacement.length ? displacement[i] : 0;
    if (typeof h !== "number" || !isFinite(h) || !isFinite(d) || h * length !== handle[axis] * d) return false;
    if (!length && h !== 0) return false;
  }
  return true;
}

export function pennerProgram(id: PennerId): string {
  const p = findPenner(id);
  if (!p) throw new Error("Invalid Penner preset");
  const both = p.direction === "in-out";
  const lines = ["function htbOut(x) {"];
  if (p.family === "back") {
    lines.push("  var s = " + (both ? "1.70158 * 1.525" : "1.70158") + ";",
      "  return 1 + (1-x)*(1-x)*((s+1)*x-1);");
  } else if (p.family === "elastic") {
    lines.push("  return 1 - Math.pow(2, -10*x)*Math.cos(2*Math.PI*x/" + (both ? "0.45" : "0.3") + ");");
  } else {
    lines.push("  var t = 11*x;",
      "  if (t < 4) { return t*t/16; }",
      "  if (t < 8) { return 0.75 + (t-6)*(t-6)/16; }",
      "  if (t < 10) { return 0.9375 + (t-9)*(t-9)/16; }",
      "  return 0.984375 + (t-10.5)*(t-10.5)/16;");
  }
  lines.push("}", "function htbEase(u) {", "  if (u === 0 || u === 1) { return u; }");
  if (both) lines.push("  if (u < 0.5) { return (1-htbOut(1-2*u))/2; }", "  return (1+htbOut(2*u-1))/2;");
  else lines.push(p.direction === "out" ? "  return htbOut(u);" : "  return 1-htbOut(1-u);");
  lines.push("}", "function htbBase(at) {",
    "  if (numKeys < 1) { return value; }",
    "  if (at <= key(1).time) { return key(1).value; }",
    "  if (at >= key(numKeys).time) { return key(numKeys).value; }",
    "  var k = nearestKey(at).index;",
    "  if (key(k).time > at) { k--; }",
    "  var a = key(k), b = key(k+1);",
    "  if (at === a.time) { return a.value; }",
    "  var u = (at-a.time)/(b.time-a.time);",
    "  return htbAdd(a.value, htbAdd(b.value, a.value, -1), htbEase(u));",
    "}");
  return lines.join("\n");
}
