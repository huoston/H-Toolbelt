/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-27
 * Modified: 2026-12-27
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { runInNewContext } from "node:vm";
import { parse } from "acorn";
import { expect, it } from "vitest";
import { DYNAMICS_PRESETS, oscillation } from "./dynamics";
import { buildExpression } from "./expressions";
import { buildLoopExpression, LOOP_TYPES, LOOP_DIRECTIONS } from "./loop";
import { classify, compose, dynamicsStage, edit, loopStage, empty } from "./expression-composer";

const preset = DYNAMICS_PRESETS[1];
const dyn = { stage: "dynamics", value: dynamicsStage(preset.kind, preset.amplitude, preset.frequency, preset.decay) } as const;
const loop = { stage: "loop", value: loopStage("cycle", "out", 1) } as const;
const both = edit(edit(empty, dyn), loop);
const text = compose(both);

it("commutes, round trips and edits only the requested stage", () => {
  expect(compose(edit(edit(empty, loop), dyn))).toBe(text);
  expect(classify(text.replace(/\n/g, "\r\n"))).toEqual({ kind: "managed", config: both });
  expect(classify(text.replace(/\n/g, "\r")).kind).toBe("managed");
  const replaced = edit(both, { stage: "dynamics", value: DYNAMICS_PRESETS[5] });
  expect(replaced.loop).toEqual(loop.value);
  expect(compose(replaced)).not.toContain("bounce");
  expect(edit(both, { stage: "loop", value: null })).toEqual(edit(empty, dyn));
  const onlyLoop = edit(both, { stage: "dynamics", value: null });
  expect(onlyLoop).toEqual(edit(empty, loop));
  expect(compose(edit(onlyLoop, { stage: "loop", value: null }))).toBe("");
  expect(classify("").kind).toBe("empty");
  expect(classify(null).kind).toBe("unreadable");
  expect(classify("value").kind).toBe("external");
});

it.each(["v2", "NaN", "Infinity", "-1", "1001", "1.5", "01", "1+0", "1 extra"])("rejects %s", field => {
  const changed = field === "v2" ? text.replace("v1", field) : text.replace("out 1", "out " + field);
  expect(classify(changed).kind).toBe("modified");
});

it("requires the full canonical document", () => {
  for (const changed of [text + " ", text + "\nvalue;", text.split("\n")[0],
    text.replace("cycle", "other"), text.replace("out", "up"), text.replace("keyframes", "custom"),
    text.replace("bounce 0.1", "bounce 0.18"), text.replace("0.1", "NaN"), text.replace("velocityAtTime", "valueAtTime")]) {
    expect(classify(changed).kind).toBe("modified");
  }
});

it.each(DYNAMICS_PRESETS)("adopts only exact $id and preserves its numerical response", p => {
  const legacy = buildExpression(p.kind, p);
  const config = edit(empty, { stage: "dynamics", value: dynamicsStage(p.kind, p.amplitude, p.frequency, p.decay) });
  expect(classify(legacy)).toEqual({ kind: "legacy", config });
  expect(classify(legacy.replace("var amp", "var  amp")).kind).toBe("modified");
  const source = compose(config);
  parse(source, { ecmaVersion: 3 });
  for (const time of [-2, 0, 0.1, 2, 2.13, 2.31]) {
    const context = signal(time);
    expect(runInNewContext(source, context)).toBeCloseTo(runInNewContext(legacy, signal(time)), 10);
  }
});

function signal(time: number) {
  const times = [-1, 0, 2];
  const valueAtTime = (t: number) => t < 0 ? Math.max(-10, 10*t) : Math.min(40, 20*t);
  return { time, value: valueAtTime(time), valueAtTime, numKeys: 3, thisComp: { frameDuration: 1/30 },
    key: (i: number) => ({ time: times[i-1] }),
    nearestKey: (t: number) => ({ index: t < -.5 ? 1 : t < 1 ? 2 : 3 }),
    velocityAtTime: (t: number) => t < -1 ? 0 : t < 0 ? 10 : 20 };
}

for (const { id: type } of LOOP_TYPES) for (const { id: dir } of LOOP_DIRECTIONS) {
  it("preserves native " + type + " " + dir + " including argument normalization", () => {
    for (const count of [0, 1, -2, NaN, Infinity, 2.8, 1001]) {
      const legacy = buildLoopExpression(type, dir, count);
      const config = edit(empty, { stage: "loop", value: loopStage(type, dir, count) });
      expect(classify(legacy)).toEqual({ kind: "legacy", config });
      expect(classify(legacy + ";").kind).toBe("modified");
      const source = compose(config);
      expect(classify(source)).toEqual({ kind: "managed", config });
      expect(source.split("\n").pop()).toBe(legacy.split("\n").pop());
      parse(source, { ecmaVersion: 3 });
      if (type === "continue") expect(source).toBe(compose(edit(empty, { stage: "loop", value: loopStage(type, dir, 0) })));
    }
  });
}

it("repeats the interior arrival on nonuniform keys and keeps the original last key", () => {
  expect(runInNewContext(text, signal(2))).toBe(40);
  expect(runInNewContext(text, signal(4))).toBe(0);
  expect(runInNewContext(text, signal(2.125))).toBeCloseTo(2.5 + 10 * oscillation(preset, .125));
});

it("keeps positive canonical custom legacy parameters and refuses corrupt or ambiguous numbers", () => {
  const custom = { amplitude: .037, frequency: 2.1, decay: 5 };
  const original = buildExpression("elastic", custom);
  const parsed = classify(original);
  if (parsed.kind !== "legacy") throw new Error("Expected legacy ownership");
  const config = edit(parsed.config, loop);
  expect(classify(compose(config))).toEqual({ kind: "managed", config });
  expect(config.dynamics).toEqual({ kind: "elastic", ...custom });
  for (const n of ["0", "-1", "Infinity", "0.0370", "1e-7", "1 + 1"]) {
    expect(classify(original.replace("0.037", n)).kind).toBe("modified");
  }
});

it("samples a curved base and its incoming velocity exactly once at the mapped time", () => {
  const reads: number[] = [];
  const velocities: number[] = [];
  const result = runInNewContext(text, {
    ...signal(2.125),
    valueAtTime(t: number) { reads.push(t); return t*t; },
    velocityAtTime(t: number) { velocities.push(t); return 7; },
  });
  expect(reads).toEqual([.125]);
  expect(velocities).toEqual([-(1/30)/10]);
  expect(result).toBeCloseTo(.125**2 + 7 * oscillation(preset,.125), 10);
});
