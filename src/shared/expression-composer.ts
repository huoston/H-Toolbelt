/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-27
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { buildExpression, findExpressionKind, formatNumber, oscillationFactor } from "./expressions";
import type { ExpressionKind, ExpressionParams } from "./expressions";
import { buildLoopExpression, findLoopDir, findLoopType, normalizeCount } from "./loop";
import type { LoopDir, LoopType } from "./loop";
import { findPenner, pennerProgram } from "./penner";
import type { PennerId } from "./penner";

export type DynamicsStage = ExpressionParams & { kind: ExpressionKind };

function parameter(n: number): boolean {
  return typeof n === "number" && isFinite(n) && n > 0 && n < 1e21 && +formatNumber(n) === n;
}

export function dynamicsStage(kind: string, amplitude: number, frequency: number, decay: number): DynamicsStage | null {
  const effect = findExpressionKind(kind);
  if (!effect || !parameter(amplitude) || !parameter(frequency) || !parameter(decay)) return null;
  return { kind: effect, amplitude, frequency, decay };
}

type LoopStage =
  | { type: "continue"; dir: LoopDir }
  | { type: "cycle" | "pingpong" | "offset"; dir: LoopDir; count: number };

export type Composer = {
  base: "keyframes";
  dynamics: DynamicsStage | null;
  loop: LoopStage | null;
} & ({ version: 1; penner: null } | { version: 2; penner: PennerId | null });

export type StageEdit =
  | { stage: "penner"; value: PennerId | null }
  | { stage: "dynamics"; value: DynamicsStage | null }
  | { stage: "loop"; value: LoopStage | null };

export const empty: Composer = { version: 2, base: "keyframes", penner: null, dynamics: null, loop: null };

export function loopStage(type: LoopType, dir: LoopDir, count: number): LoopStage {
  return type === "continue" ? { type, dir } : { type, dir, count: normalizeCount(count) };
}

export function edit(c: Composer, change: StageEdit): Composer {
  return {
    version: 2, base: "keyframes",
    penner: change.stage === "penner" ? change.value : c.penner,
    dynamics: change.stage === "dynamics" ? change.value : c.dynamics,
    loop: change.stage === "loop" ? change.value : c.loop,
  };
}

function loopText(l: LoopStage): string {
  return buildLoopExpression(l.type, l.dir, l.type === "continue" ? 0 : l.count);
}

const v1 = "// H-Toolbelt Composer v1 | keyframes | ";
const v2 = "// H-Toolbelt Composer v2 | keyframes | ";

export function compose(c: Composer): string {
  const p = c.dynamics;
  const l = c.loop;
  const spec = l ? l.type + " " + l.dir + (l.type === "continue" ? "" : " " + l.count) : "-";
  const dynamics = p ? [p.kind, formatNumber(p.amplitude), formatNumber(p.frequency), formatNumber(p.decay)].join(" ") : "-";
  // Preserve the complete v1 body when no Penner stage is present.
  const prefix = c.version === 1 ? v1 : v2 + (c.penner || "-") + " | ";
  const header = prefix + dynamics + " | " + spec + " | end\n";
  if (p || c.penner) return header + signalProgram(p, l, c.penner);
  return l ? header + loopText(l).split("\n")[1] : "";
}

// Keep mapping and oscillation in one program. Never sample a previous output.
function signalProgram(p: DynamicsStage | null, l: LoopStage | null, easing: PennerId | null): string {
  const base = easing ? "htbBase" : "valueAtTime";
  const lines = [
    "function htbAdd(a, b, scale) {",
    "  if (typeof a === 'number') { return a + b * scale; }",
    "  var result = [];",
    "  for (var i = 0; i < a.length; i++) { result[i] = a[i] + b[i] * scale; }",
    "  return result;",
    "}",
  ];
  if (easing) lines.push(pennerProgram(easing));
  lines.push("var sampleTime = time, shift = 0, delta;");
  if (l) {
    const out = l.dir === "out";
    lines.push("if (numKeys > 1 && time " + (out ? "> key(numKeys)" : "< key(1)") + ".time) {");
    if (l.type === "continue") {
      lines.push(
        "  var edge = key(" + (out ? "numKeys" : "1") + ").time;",
        "  var step = thisComp.frameDuration / 10;",
        "  var near = edge " + (out ? "-" : "+") + " step;",
        "  var far = edge " + (out ? "-" : "+") + " 2 * step;",
        "  delta = htbAdd(" + base + "(" + (out ? "near" : "far") + "), " + base + "(" + (out ? "far" : "near") + "), -1);",
        "  shift = (time - edge) / step;"
      );
    } else {
      lines.push(
        "  var span = " + (l.count ? "Math.min(" + l.count + ", numKeys - 1)" : "numKeys - 1") + ";",
        "  var start = key(" + (out ? "numKeys - span" : "1") + ").time;",
        "  var stop = key(" + (out ? "numKeys" : "1 + span") + ").time;",
        "  var phase = (time - start) / (stop - start);",
        "  if (Math.abs(phase - Math.round(phase)) < 1e-10) { phase = Math.round(phase); }",
        "  var turns = Math.floor(phase);",
        "  var fraction = phase - turns;"
      );
      if (l.type === "pingpong") lines.push("  if (turns % 2 !== 0) { fraction = 1 - fraction; }");
      lines.push("  sampleTime = fraction === 1 ? stop : start + fraction * (stop - start);");
      if (l.type === "offset") lines.push(
        "  delta = htbAdd(" + base + "(stop), " + base + "(start), -1);",
        "  shift = turns;"
      );
    }
    lines.push("}");
  }
  lines.push("var base = " + base + "(sampleTime);");
  if (p) lines.push(
    "var n = numKeys > 0 ? nearestKey(sampleTime).index : 0;",
    "if (n > 0 && key(n).time > sampleTime) { n--; }",
    "if (n > 0) {",
    "  var amp = " + formatNumber(p.amplitude) + ", freq = " + formatNumber(p.frequency) +
      ", decay = " + formatNumber(p.decay) + ";",
    "  var t = sampleTime - key(n).time;",
    "  var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);",
    "  base = htbAdd(base, v, " + oscillationFactor(p.kind) + ");",
    "}"
  );
  lines.push("shift === 0 ? base : htbAdd(base, delta, shift);");
  return lines.join("\n");
}

type Ownership =
  | { kind: "empty" | "legacy" | "managed"; config: Composer }
  | { kind: "external" | "modified" | "unreadable" };

function parseLoop(type: string, dir: string, count: string | undefined): LoopStage | null {
  const mode = findLoopType(type);
  const side = findLoopDir(dir);
  if (!mode || !side) return null;
  if (mode === "continue") return !count ? loopStage(mode, side, 0) : null;
  if (!count || !/^\d{1,4}$/.test(count) || normalizeCount(+count) !== +count) return null;
  return loopStage(mode, side, +count);
}

export function classify(source: string | null): Ownership {
  if (source === null) return { kind: "unreadable" };
  if (source === "") return { kind: "empty", config: empty };
  const text = source.replace(/\r\n?/g, "\n");
  if (text.indexOf("// H-Toolbelt") !== 0) return { kind: "external" };
  const fields = text.split("\n")[0].split(" | ");
  const old = text.indexOf(v1) === 0 && fields.length === 5;
  if (old || (text.indexOf(v2) === 0 && fields.length === 6)) {
    const parts = fields[fields.length - 2].split(" ");
    const loop = parseLoop(parts[0], parts[1], parts[2]);
    const params = fields[fields.length - 3].split(" ");
    const dynamics = dynamicsStage(params[0], +params[1], +params[2], +params[3]);
    const preset = old ? null : findPenner(fields[2]);
    const config: Composer = old
      ? { version: 1, base: "keyframes", penner: null, dynamics, loop }
      : { version: 2, base: "keyframes", penner: preset ? preset.id : null, dynamics, loop };
    if (compose(config) === text) return { kind: "managed", config };
  } else {
    const legacy = /^\/\/ H-Toolbelt (bounce|elastic) [^\n]*\nvar amp = ([\d.]+);\nvar freq = ([\d.]+);\nvar decay = ([\d.]+);/.exec(text);
    if (legacy) {
      const p = dynamicsStage(legacy[1], +legacy[2], +legacy[3], +legacy[4]);
      if (p && buildExpression(p.kind, p) === text) {
        return { kind: "legacy", config: edit(empty, { stage: "dynamics", value: p }) };
      }
    }
    const match = /\nloop(In|Out)\("([a-z]+)"(, (\d+))?\)$/.exec(text);
    if (match) {
      const loop = parseLoop(match[2], match[1] === "In" ? "in" : "out", match[4]);
      if (loop && loopText(loop) === text) {
        return { kind: "legacy", config: edit(empty, { stage: "loop", value: loop }) };
      }
    }
  }
  return { kind: "modified" };
}
