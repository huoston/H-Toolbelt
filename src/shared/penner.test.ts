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

import { runInNewContext } from "node:vm";
import { parse } from "acorn";
import { expect, it } from "vitest";
import { compose, edit, empty } from "./expression-composer";
import { PENNER_PRESETS, penner } from "./penner";
import type { PennerId } from "./penner";

// Independent quarter-point values from the classic cubic, phase-shifted sine and impact equations.
const quarters: Record<PennerId, number[]> = {
  "back-in": [-.0641365625, -.0876975, .1825903125],
  "back-out": [.8174096875, 1.0876975, 1.0641365625],
  "back-in-out": [-.09968184375, .5, 1.09968184375],
  "elastic-in": [-.00552427172802, -.015625, .08838834764832],
  "elastic-out": [.91161165235168, 1.015625, 1.00552427172802],
  "elastic-in-out": [.011969444423734, .5, .988030555576266],
  "bounce-in": [.02734375, .234375, .52734375],
  "bounce-out": [.47265625, .765625, .97265625],
  "bounce-in-out": [.1171875, .5, .8828125],
};

it("offers exactly the nine fixed presets and rejects invalid input even at zero", () => {
  expect(PENNER_PRESETS.map(p => p.id)).toEqual(Object.keys(quarters));
  expect(() => penner("other" as PennerId, 0)).toThrow();
  for (const u of [-1, 1.01, NaN, Infinity, -Infinity, null, "0"]) {
    expect(() => penner("back-out", u as number)).toThrow();
  }
});

it.each(PENNER_PRESETS)("checks $label in the preview and ES3 program on irregular keys", ({ id, family }) => {
  const source = compose(edit(empty, { stage: "penner", value: id }));
  parse(source, { ecmaVersion: 3 });
  const times = [-2, 1, 3, 7];
  const values = [-30, 10, -100, -100];
  const evaluate = (time: number) => runInNewContext(source, {
    time, numKeys: times.length,
    key: (k: number) => ({ time: times[k-1], value: values[k-1] }),
    nearestKey: (t: number) => ({ index: 1 + times.reduce((a, b, i) =>
      Math.abs(t-b) < Math.abs(t-times[a]) ? i : a, 0) }),
  });
  expect(penner(id, 0)).toBe(0);
  expect(penner(id, 1)).toBe(1);
  expect(evaluate(-3)).toBe(-30);
  expect(evaluate(9)).toBe(-100);
  times.forEach((time, i) => expect(evaluate(time)).toBe(values[i]));
  quarters[id].forEach((v, i) => {
    const u = (i+1)/4;
    expect(penner(id, u)).toBeCloseTo(v, 12);
    expect(evaluate(-2 + 3*u)).toBeCloseTo(-30 + 40*v, 10);
    expect(evaluate(1 + 2*u)).toBeCloseTo(10 - 110*v, 10);
    expect(evaluate(3 + 4*u)).toBe(-100);
  });
  const samples = Array.from({ length: 1001 }, (_, i) => penner(id, i/1000));
  expect(samples.every(Number.isFinite)).toBe(true);
  expect(samples.some(v => v < 0 || v > 1)).toBe(family !== "bounce");
});

it.each([4, 8, 10])("checks Bounce impact %i/11 and both neighboring arcs", impact => {
  const u = impact/11;
  expect(penner("bounce-out", u)).toBe(1);
  const h = 1e-6;
  const speed = 5.5 / Math.pow(2, [4,8,10].indexOf(impact));
  expect(penner("bounce-out", u-h)).toBeCloseTo(1-speed*h+7.5625*h*h, 12);
  expect(penner("bounce-out", u+h)).toBeCloseTo(1-speed*h/2+7.5625*h*h, 12);
});

it("corrects Elastic endpoints without flattening their neighbors", () => {
  expect(penner("elastic-out", 1-1e-12)).toBeCloseTo(1 + 1/2048, 12);
  expect(penner("elastic-in", 1e-12)).toBeCloseTo(-1/2048, 12);
});
