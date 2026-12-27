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

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parse } from "acorn";

const read = path => readFileSync("dist/cep/" + path, "utf8");
const asset = read("main/index.html").match(/src="\.\.\/(assets\/[^"]+\.cjs)"/)[1];
const ui = read(asset);
const id = ui.match(/HTB-[a-f0-9]{12}/)?.[0];
assert.ok(id);

// Three linear keys at -1, 0 and 2 seconds with values -10, 0 and 40.
const times = [-1, 0, 2];
const base = t => t < 0 ? Math.max(-10, 10*t) : Math.min(40, 20*t);
const speed = t => t < -1 || t >= 2 ? 0 : t < 0 ? 10 : 20;
const bounce = t => .1 * Math.abs(Math.sin(2.5*Math.PI*t)) * Math.exp(-6*t);
const response = t => t < 0 ? 0 : t < 2 ? 10*bounce(t) : 20*bounce(t-2);

// Linear fixture only. Walk whole intervals instead of using the emitted phase formula.
function referenceLoop(time, out, mode, count) {
  const start = out && count === 1 ? 0 : -1;
  const end = !out && count === 1 ? 0 : 2;
  if (mode === "continue") return out ? 40 + 20*(time-2) : -10 + 10*(time+1);
  let turns = 0;
  while (time >= end) { time -= end-start; turns++; }
  while (time < start) { time += end-start; turns--; }
  if (mode === "pingpong" && turns % 2) return base(end-(time-start));
  return base(time) + (mode === "offset" ? turns*(base(end)-base(start)) : 0);
}

// Hand-selected expected base and effective oscillation time, independent of the mapper.
const cases = [
  ["cycle", "out", 0, 3.125, 2.5, .125],
  ["cycle", "out", 0, 5, -10, -1],
  ["cycle", "in", 0, -2.875, 2.5, .125],
  ["cycle", "in", 0, -4, -10, -1],
  ["cycle", "out", 1, 2.125, 2.5, .125],
  ["cycle", "in", 1, -1.25, -2.5, -.25],
  ["pingpong", "out", 0, 3.875, 2.5, .125],
  ["pingpong", "out", 0, 5, -10, -1],
  ["pingpong", "out", 0, 8, 40, 2],
  ["pingpong", "in", 0, -2.125, 2.5, .125],
  ["pingpong", "in", 0, -4, 40, 2],
  ["pingpong", "in", 1, -1.25, -7.5, -.75],
  ["offset", "out", 0, 6.125, 102.5, .125],
  ["offset", "out", 1, 4, 80, 0],
  ["offset", "in", 0, -2.875, -47.5, .125],
  ["offset", "in", 1, -2.25, -22.5, -.25],
  ["continue", "out", 999, 2.125, 42.5, 2.125],
  ["continue", "in", 999, -1.125, -11.25, -1.125],
];

class CompItem {}
const prop = {
  name: "Test", matchName: "Test", propertyType: 1, propertyValueType: 1,
  numKeys: 3, canSetExpression: true, keyTime: i => times[i-1],
  expressionEnabled: false, expressionError: "", text: "",
  get expression() { return this.text; },
  set expression(text) { this.text = text; this.expressionEnabled = !!text; },
  valueAtTime(t, pre) {
    assert.equal(typeof pre, "boolean");
    return base(t);
  },
};
const comp = new CompItem();
comp.frameDuration = 1/30;
comp.selectedLayers = [{ name: "Fixture", locked: false, selectedProperties: [prop] }];
let groups = 0;
Object.assign(globalThis, {
  $: {}, BridgeTalk: { appName: "aftereffects" }, CompItem,
  PropertyType: { PROPERTY: 1 }, PropertyValueType: { OneD: 1 },
  app: { project: { activeItem: comp },
    beginUndoGroup() { assert.equal(groups++, 0); }, endUndoGroup() { assert.equal(--groups, 0); } },
});
await import("../dist/cep/jsx/index.js");
const api = $["com.huoston.htoolbelt"];
assert.equal(api.hostBuild(), id);
for (const name of ["inspectComposer", "applyExpression", "applyLoop", "removeLoop", "removeDynamics"]) {
  assert.equal(typeof api[name], "function");
  assert.ok(ui.includes(name), "Missing UI call to " + name);
}

let samples = 0;
const programs = new Set();
function check(time, expected, native) {
  const source = prop.expression;
  if (!programs.has(source)) {
    parse(source, { ecmaVersion: 3 });
    programs.add(source);
  }
  for (const factors of [[1], [1,-2], [1,-2,0], [1,-2,3]]) {
    const vector = (v, velocity = false) => factors.length === 1 ? v :
      factors.map(f => f ? f*v : velocity ? 0 : 19);
    let reads = 0;
    const context = {
      time, numKeys: 3, thisComp: { frameDuration: 1/30 }, value: vector(base(time)),
      key: i => ({ time: times[i-1] }),
      nearestKey: t => ({ index: t < -.5 ? 1 : t < 1 ? 2 : 3 }),
      valueAtTime(t) {
        assert.equal(arguments.length, 1);
        assert.ok(++reads <= 3);
        return vector(base(t));
      },
      velocityAtTime(t) {
        assert.equal(arguments.length, 1);
        return vector(speed(t), true);
      },
    };
    // Standalone calls delegate to AE. Verify their arguments against the fixture.
    if (native) context[native.fn] = (...args) => {
      assert.deepEqual(args, native.args);
      return vector(referenceLoop(time, native.fn === "loopOut", ...args));
    };
    const result = runInNewContext(source, context, { timeout: 1000 });
    const actual = [result].flat();
    const wanted = [vector(expected)].flat();
    assert.equal(actual.length, wanted.length);
    wanted.forEach((v,i) => assert.ok(Number.isFinite(actual[i]) && Math.abs(actual[i]-v) < 1e-8,
      source.split("\n")[0] + " at " + time + " expected " + v + " got " + actual[i]));
    samples++;
  }
}

function applied(result) {
  assert.equal(result.applied, 1, result.message);
  assert.equal(groups, 0);
}
for (const [type, dir, count, time, value, effective] of cases) {
  applied(api.applyLoop(type, dir, count));
  check(time, value, { fn: dir === "out" ? "loopOut" : "loopIn",
    args: type === "continue" ? [type] : [type,count] });
  applied(api.applyExpression("bounce", .1, 2.5, 6));
  assert.match(api.inspectComposer(), /Bounce Medium.*Loop/);
  check(time, value + response(effective));
  for (const t of [-1, .125, 2]) check(t, base(t) + response(t));
  const both = prop.expression;
  applied(api.removeLoop());
  check(2.125, 40 + response(2.125));
  applied(api.applyLoop(type, dir, count));
  assert.equal(prop.expression, both);
  applied(api.removeDynamics());
  applied(api.removeLoop());
  assert.equal(prop.expression, "");
}
console.log("Generated composer checks passed", id, programs.size, "ES3 programs,", samples, "controlled samples");
