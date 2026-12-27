/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
// Run after each CEP build. This exercises generated ES3, not native After Effects.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync("dist/cep/" + path, "utf8");
const asset = read("main/index.html").match(/src="\.\.\/(assets\/[^"]+\.cjs)"/)[1];
const id = read(asset).match(/HTB-[a-f0-9]{12}/)?.[0];
assert.ok(id, "Missing UI build ID");
const ns = "com.huoston.htoolbelt";
class CompItem {}
class KeyframeEase {
  constructor(speed, influence) { Object.assign(this, { speed, influence }); }
}
const keys = [1,2,3].map(i => ({
  incoming: 1, outgoing: 1, left: new KeyframeEase(i, 20), right: new KeyframeEase(i+1, 30),
}));
const calls = [];
const p = {
  name: "Position", matchName: "ADBE Position", propertyType: 1, propertyValueType: 6413,
  propertyDepth: 2, propertyIndex: 2,
  propertyGroup: () => ({ propertyIndex: 6, matchName: "ADBE Transform Group" }),
  selectedKeys: [1,2], numKeys: 3, canVaryOverTime: true, expression: "",
  isSeparationLeader: true, dimensionsSeparated: false, isSpatial: true,
  isInterpolationTypeValid: type => type === 2,
  keyTime: i => (i-1) * 2.002002002002, keyValue: i => [238.5 + 1072*(i-1), 211.5, 0],
  keyInSpatialTangent: () => [0,0,0], keyOutSpatialTangent: () => [0,0,0],
  keyRoving: () => false, keyTemporalContinuous: () => false, keyTemporalAutoBezier: () => false,
  keyInInterpolationType: i => keys[i-1].incoming, keyOutInterpolationType: i => keys[i-1].outgoing,
  keyInTemporalEase: i => [keys[i-1].left], keyOutTemporalEase: i => [keys[i-1].right],
  setInterpolationTypeAtKey(i, incoming, outgoing) {
    calls.push(i);
    Object.assign(keys[i-1], { incoming, outgoing });
  },
  setTemporalEaseAtKey(i, [left], [right]) {
    calls.push(i);
    Object.assign(keys[i-1], { left, right, incoming: 2, outgoing: 2 });
  },
};
// Each read produces fresh wrappers for the same native target. The generated
// host must compare stable IDs and property paths, not JavaScript references.
const currentComp = () => {
  const comp = new CompItem();
  comp.id = 101;
  comp.selectedLayers = [{ id: 202, name: "Shape Layer 1", matchName: "ADBE Vector Layer",
    locked: false, threeDLayer: false, selectedProperties: [{ ...p }] }];
  return comp;
};
Object.assign(globalThis, {
  $: {}, BridgeTalk: { appName: "aftereffects" }, CompItem, KeyframeEase,
  PropertyType: { PROPERTY: 1 }, PropertyValueType: { ThreeD_SPATIAL: 6413, TwoD_SPATIAL: 6415 },
  KeyframeInterpolationType: { LINEAR: 1, BEZIER: 2, HOLD: 3 },
  app: { project: { get activeItem() { return currentComp(); } },
    beginUndoGroup() { calls.push("begin"); }, endUndoGroup() { calls.push("end"); } },
});
await import("../dist/cep/jsx/index.js");
const api = $[ns];
assert.equal(api.hostBuild(), id);
const apply = ticket => api.applyEasing([.45,0,.55,1], "each", ticket).applied;
const original = p.keyTime;
p.keyTime = i => { if (i === 2) throw new TypeError("test fault"); return original(i); };
const refused = api.inspectEasing();
assert.match(refused.diagnostics[0], /K2 · keyTime\(2\) · call threw TypeError: test fault/);
p.keyTime = original;
assert.equal(apply(refused.ticket), 0);
const ready = JSON.parse(JSON.stringify(api.inspectEasing()));
assert.deepEqual(ready.targets[0].keys.map(k => k.index), [1,2]);
assert.deepEqual(calls, []);
const expected = structuredClone(keys);
expected[0].outgoing = expected[1].incoming = 2;
expected[0].right = expected[1].left = { speed: 0, influence: 45 };
assert.equal(apply(ready.ticket), 2);
assert.equal(apply(ready.ticket), 0);
assert.deepEqual(calls, ["begin",1,1,1,2,2,2,"end"]);
assert.ok(Math.abs(keys[1].left.influence - 45) < 1e-8);
expected[1].left = { speed: 0, influence: keys[1].left.influence };
assert.deepEqual(structuredClone(keys), expected);
console.log("Generated easing checks passed", id, asset);
