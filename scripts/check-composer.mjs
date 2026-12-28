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

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parse } from "acorn";
import { simple } from "acorn-walk";

const read = path => readFileSync("dist/cep/" + path, "utf8");
const asset = read("main/index.html").match(/src="\.\.\/(assets\/[^"]+\.cjs)"/)[1];
const ui = read(asset);
const id = ui.match(/HTB-[a-f0-9]{12}/)?.[0];
assert.ok(id);

// Node evaluates the old chain normally. Check the emitted control flow too.
const host = read("jsx/index.js");
let widthSource;
simple(parse(host, { ecmaVersion: "latest" }), {
  FunctionDeclaration(node) {
    if (node.id.name !== "prepare") return;
    const body = node.body.body;
    const i = body.findIndex(s => s.declarations?.[0].id.name === "width");
    assert.equal(body[i]?.declarations[0].init.value, 3, "Expected explicit default width 3");
    const branch = body[i + 1];
    let step = branch;
    for (const value of [0, 1, 2]) {
      assert.equal(step.type, "IfStatement");
      const assignment = step.consequent.body[0].expression;
      assert.equal(assignment.left.name, "width");
      assert.equal(assignment.right.value, value);
      step = step.alternate;
    }
    widthSource = host.slice(body[i].start, branch.end);
  },
});
assert.ok(widthSource, "Missing explicit Composer width mapping");
console.log("Generated Composer width mapping", widthSource);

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
const types = { OneD: 6417, TwoD: 6416, ThreeD: 6414, TwoD_SPATIAL: 6415, ThreeD_SPATIAL: 6413 };
const prop = {
  name: "Rotation", matchName: "ADBE Rotate Z", propertyType: 1, propertyValueType: types.OneD,
  numKeys: 3, canSetExpression: true, keyTime: i => times[i-1], keyValue: i => base(times[i-1]),
  keyInInterpolationType: () => 6613, keyOutInterpolationType: () => 6613,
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
  PropertyType: { PROPERTY: 1 }, PropertyValueType: types,
  KeyframeInterpolationType: { BEZIER: 6613, HOLD: 6614, LINEAR: 6612 },
  app: { project: { activeItem: comp },
    beginUndoGroup() { assert.equal(groups++, 0); }, endUndoGroup() { assert.equal(--groups, 0); } },
});
await import("../dist/cep/jsx/index.js");
const api = $["com.huoston.htoolbelt"];
assert.equal(api.hostBuild(), id);
for (const name of ["inspectComposer", "applyExpression", "applyLoop", "removeLoop", "removeDynamics", "applyPenner", "removePenner"]) {
  assert.equal(typeof api[name], "function");
  assert.ok(ui.includes(name), "Missing UI call to " + name);
}

let samples = 0;
const programs = new Set();
function check(time, expected, native) {
  const source = prop.expression;
  if (!programs.has(source)) {
    simple(parse(source, { ecmaVersion: 3 }), {
      Literal(node) { assert.ok(!node.regex, "Unexpected regex in generated expression"); },
      ConditionalExpression(node) {
        assert.notEqual(node.consequent.type, "ConditionalExpression");
        assert.notEqual(node.alternate.type, "ConditionalExpression");
      },
    });
    programs.add(source);
  }
  for (const factors of [[1], [1,-2], [1,-2,0], [1,-2,3]]) {
    const vector = (v, velocity = false) => factors.length === 1 ? v :
      factors.map(f => f ? f*v : velocity ? 0 : 19);
    let reads = 0;
    const context = {
      time, numKeys: 3, thisComp: { frameDuration: 1/30 }, value: vector(base(time)),
      key: i => ({ time: times[i-1], value: vector(base(times[i-1])) }),
      nearestKey: t => ({ index: t < -.5 ? 1 : t < 1 ? 2 : 3 }),
      valueAtTime(t) {
        assert.ok(!source.includes("htbEase"), "Penner must read stored endpoints");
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

const prior = samples;
const rotationAt75 = {
  "back-in": 18.25903125, "back-out": 106.41365625, "back-in-out": 109.968184375,
  "elastic-in": 8.838834764832, "elastic-out": 100.552427172802, "elastic-in-out": 98.803055557627,
  "bounce-in": 52.734375, "bounce-out": 97.265625, "bounce-in-out": 88.28125,
};
assert.equal(api.applyPenner("unknown").applied, 0);
for (const [preset, expected] of Object.entries(rotationAt75)) {
  applied(api.applyPenner(preset));
  assert.ok(prop.expression.includes(" | " + preset + " | "));
  for (const t of [-2, -1, 0, 2, 3]) check(t, base(t));
  check(1.5, expected * .4);
  check(-.25, -10 + expected * .1);
}
applied(api.removePenner());
assert.equal(prop.expression, "");
for (const source of Object.values(JSON.parse(readFileSync("src/shared/composer-v1.json", "utf8")))) {
  prop.expression = source;
  assert.match(api.inspectComposer(), /Dynamics|Loop/);
  assert.equal(prop.expression, source);
  applied(api.applyPenner("back-in"));
  applied(api.removePenner());
  assert.equal(prop.expression.slice(prop.expression.indexOf("\n")), source.slice(source.indexOf("\n")));
}
prop.expression = "";

// Replace the hand-mapped linear base in each case with an independent cubic.
const backIn = u => 2.70158*u*u*u - 1.70158*u*u;
for (const [type, dir, count, time, value, effective] of cases) {
  const out = dir === "out";
  const preset = out ? "back-in" : "back-out";
  let expected;
  if (type === "continue") {
    const dt = comp.frameDuration / 10;
    const h = dt / (out ? 2 : 1);
    const speed = (out ? 40 : 10) * (backIn(1-h) - backIn(1-2*h)) / dt;
    expected = out ? 40 + speed*(time-2) : -10 + speed*(time+1);
  } else {
    const u = effective < 0 ? effective + 1 : effective / 2;
    const eased = out ? backIn(u) : 1-backIn(1-u);
    expected = value + (effective < 0 ? 10 : 40) * (eased-u);
  }
  applied(api.applyPenner(preset));
  applied(api.applyLoop(type, dir, count));
  check(time, expected);
  applied(api.applyExpression("bounce", .1, 2.5, 6));
  check(time, expected + response(effective));
  applied(api.removeLoop());
  check(2.125, 40 + response(2.125));
  applied(api.removeDynamics());
  applied(api.removePenner());
}
console.log("Generated Penner checks passed", id, "9 presets,", samples-prior, "controlled samples");

// Controlled Rotation readings from the four-key track at 24 fps.
const keys = [0, 3, 4, 6];
comp.frameDuration = 1/24;
prop.numKeys = keys.length;
prop.keyTime = i => keys[i-1];
const step = comp.frameDuration / 10;
const rotation = new Map([
  [0, 0], [3, 0], [4, 90], [6, 120],
  [3-2*step, 0], [3-step, 0],
  [4-2*step, 89.249267578125], [4-step, 89.62646484375],
  [6-2*step, 119.874877929688], [6-step, 119.937744140625],
]);
prop.valueAtTime = t => rotation.get(Math.max(0, Math.min(t, 6)));
const first = api.applyExpression("bounce", .1, 2.5, 6);
applied(first);
assert.match(first.message, /1 of 3 arrivals eased/);
applied(api.applyLoop("cycle", "out", 0));
assert.match(api.inspectComposer(), /Bounce Medium.*Cycle out, keys 0/);
const both = prop.expression;
for (const time of [4 + 3/24, 10 + 3/24]) {
  const result = runInNewContext(both, {
    time, numKeys: keys.length, thisComp: comp, key: i => ({ time: keys[i-1] }),
    nearestKey: () => ({ index: 3 }), velocityAtTime: () => 90,
    valueAtTime: t => 90 + 15*(t-4),
  }, { timeout: 1000 });
  assert.ok(Math.abs(result - (90 + 15/8 + 90*bounce(1/8))) < 1e-8);
  samples++;
}
applied(api.removeDynamics());
applied(api.applyExpression("bounce", .1, 2.5, 6));
assert.equal(prop.expression, both);
applied(api.removeLoop());
applied(api.removeDynamics());

// Fixed widths must reject other shapes. Spatial properties infer either vector width.
for (const [type, widths] of [
  [types.OneD, [1]], [types.TwoD, [2]], [types.ThreeD, [3]],
  [types.TwoD_SPATIAL, [2, 3]], [types.ThreeD_SPATIAL, [2, 3]],
]) {
  prop.propertyValueType = type;
  for (const width of [1, 2, 3]) {
    prop.valueAtTime = t => width === 1 ? -7.25*t : [t, -t, 19].slice(0, width);
    const result = api.applyLoop("cycle", "out", 0);
    if (widths.includes(width)) {
      applied(result);
      applied(api.removeLoop());
    } else {
      assert.equal(result.applied, 0);
      assert.match(result.message, /Invalid numeric sample/);
      assert.equal(prop.expression, "");
    }
  }
}
console.log("Generated composer checks passed", id, programs.size, "ES3 programs,", samples, "controlled samples");
