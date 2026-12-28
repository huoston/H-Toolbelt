/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
// Controlled AE values. Each selection read produces fresh wrappers.
import assert from "node:assert/strict";

const scalar = 6417, linear = 6612, bezier = 6613, hold = 6614;
const posterize = "ADBE Posterize Time";

function key(time, value, selected = true, channels = 1) {
  const ease = () => Array.from({ length: channels }, () => ({ speed: 0, influence: 100/3 }));
  return { time, value, selected, label: 0, left: linear, right: linear, incoming: ease(), outgoing: ease() };
}

// Independent evaluator for fixture keys with one-third handles (cubic Hermite).
function sample(keys, t, spatial) {
  if (t <= keys[0].time) return keys[0].value;
  const i = keys.findIndex(k => k.time > t);
  if (i === -1) return keys.at(-1).value;
  const a = keys[i-1], b = keys[i];
  if (a.right === hold) return a.value;
  const dt = b.time - a.time, u = (t - a.time) / dt;
  const x = [a.value].flat(), y = [b.value].flat();
  const length = Math.hypot(...x.map((v,d) => y[d] - v));
  const result = x.map((v, d) => {
    const delta = y[d] - v;
    if (a.right === linear && b.left === linear) return v + delta*u;
    const slope = ease => spatial ? ease[0].speed * delta/length : ease[d].speed;
    const m = a.right === linear ? delta : slope(a.outgoing)*dt;
    const n = b.left === linear ? delta : slope(b.incoming)*dt;
    return v + delta*u*u*(3-2*u) + m*u*(1-u)**2 - n*u*u*(1-u);
  });
  return result.length === 1 ? result[0] : result;
}

export function track(rows = [[1,0],[2,40],[4,100]], type = scalar) {
  const width = type === 6414 ? 3 : type === 6416 ? 2 : 1;
  const keys = rows.map(([t,v,s],i) => ({ ...key(t,v,s,width), label: i+1 }));
  const at = i => keys[i-1];
  const spatial = type === 6413 || type === 6415;
  const name = spatial ? "ADBE Position" : "ADBE Slider Control-0001";
  const zero = i => at(i).value.map(() => 0);
  return {
    keys, name, matchName: name, propertyDepth: 2, propertyIndex: 1, propertyType: 6212,
    propertyGroup: () => ({ matchName: spatial ? "ADBE Transform Group" : "ADBE Slider Control", propertyIndex: 2 }),
    propertyValueType: type, canVaryOverTime: true, expression: "", expressionEnabled: false,
    isSpatial: spatial, isSeparationLeader: spatial, dimensionsSeparated: false,
    get numKeys() { return keys.length; },
    get selectedKeys() { return keys.flatMap((k,i) => k.selected ? [i+1] : []); },
    keyInInterpolationType: i => at(i).left, keyOutInterpolationType: i => at(i).right,
    keyInTemporalEase: i => at(i).incoming, keyOutTemporalEase: i => at(i).outgoing,
    keyTime: i => at(i).time, keyValue: i => at(i).value, keySelected: i => at(i).selected,
    keyLabel: i => at(i).label, keyInSpatialTangent: zero, keyOutSpatialTangent: zero,
    keySpatialContinuous: () => false, keySpatialAutoBezier: () => false, keyRoving: () => false,
    keyTemporalAutoBezier: () => false, keyTemporalContinuous: () => false,
    setSpatialContinuousAtKey() {}, setSpatialAutoBezierAtKey() {}, setSpatialTangentsAtKey() {},
    setTemporalContinuousAtKey() {}, setTemporalAutoBezierAtKey() {}, setRovingAtKey() {},
    isInterpolationTypeValid: () => true,
    valueAtTime: t => sample(keys, t, spatial),
    setValueAtKey(i, value) { at(i).value = value; },
    setSelectedAtKey(i, selected) { at(i).selected = selected; },
    setLabelAtKey(i, label) { at(i).label = label; },
    setTemporalEaseAtKey(i, incoming, outgoing) {
      Object.assign(at(i), { incoming, outgoing, left: bezier, right: bezier });
    },
    setInterpolationTypeAtKey(i,left,right) { Object.assign(at(i), { left, right }); },
    removeKey(i) { keys.splice(i-1,1); },
    addKey(time) {
      const k = key(time, typeof rows[0][1] === 'number' ? 0 : rows[0][1].map(() => 0), false, width);
      keys.push(k);
      keys.sort((a,b) => a.time-b.time);
      return keys.indexOf(k)+1;
    },
  };
}

export function layer(id, ...properties) {
  const items = [{ matchName: "ADBE Tint", name: "Original", enabled: true }];
  let generation = 0;
  function group() {
    const revision = generation;
    function live(target) {
      return new Proxy(target, { get(obj, key) {
        assert.equal(generation, revision, "stale indexed-group reference");
        return obj[key];
      } });
    }
    return live({
      matchName: "ADBE Effect Parade", propertyType: 6214, numProperties: items.length,
      canAddProperty: name => row.available && name === posterize,
      addProperty(name) {
        assert.equal(name, posterize);
        generation++;
        items.push({ matchName: name, name: "Localizado", enabled: true, param: {
          matchName: posterize + "-0001", propertyType: 6212, propertyIndex: 1,
          propertyValueType: scalar, numKeys: 0, expression: "", expressionEnabled: false,
          hasMin: true, hasMax: true, minValue: 1, maxValue: 99, value: 24,
          setValue(value) { this.value = value; },
          ...row.newParameter,
        } });
        return group().property(items.length);
      },
      property(index) {
        const item = items[index-1];
        return live({ ...item, propertyIndex: index, property: i => i === 1 && live(item.param),
          remove() { items.splice(index-1,1); generation++; } });
      },
    });
  }
  const row = {
    id, name: "Layer " + id, locked: false, threeDLayer: false, effectsActive: true,
    available: true, newParameter: {}, items, property: group,
    get selectedProperties() { return properties.map(p => Object.create(p)); },
  };
  return row;
}

export function timingFixture(...rows) {
  const events = [];
  class CompItem {
    id = 100;
    frameDuration = 1/24;
    displayStartTime = 83.21;
    get selectedLayers() { return rows.map(r => Object.create(r)); }
  }
  const comp = new CompItem();
  const globals = {
    CompItem, app: { effects: [{ matchName: posterize }], project: { get activeItem() { return Object.create(comp); } },
      beginUndoGroup() { events.push("begin"); }, endUndoGroup() { events.push("end"); } },
    PropertyType: { PROPERTY: 6212, INDEXED_GROUP: 6214 },
    PropertyValueType: { OneD: scalar, TwoD: 6416, ThreeD: 6414, ThreeD_SPATIAL: 6413,
      TwoD_SPATIAL: 6415, SHAPE: 6423, TEXT_DOCUMENT: 6424, MARKER: 6420 },
    KeyframeInterpolationType: { LINEAR: linear, BEZIER: bezier, HOLD: hold },
    KeyframeEase: class { constructor(speed, influence) { Object.assign(this, { speed, influence }); } },
  };
  return { globals, comp, events };
}

export function exerciseTiming(apply, install) {
  const a = track(), b = track([[1,0],[2,30],[3,100],[6,50,false]]);
  const unsupported = track();
  unsupported.expression = "// disabled";
  const one = layer(1, a, unsupported), two = layer(2, b);
  unsupported.propertyIndex = 2;
  const batch = timingFixture(one, two);
  install(batch.globals);
  assert.equal(apply("fps",12).applied, 2);
  assert.equal(apply("fps",8).applied, 2);
  assert.equal(apply("fps",8).unchanged, 2);
  for (const r of [one,two]) {
    assert.equal(r.items.length, 2);
    assert.equal(r.items[1].param.value, 8);
  }
  const reversed = apply("reverse",0);
  assert.match(reversed.message, /Partial.*Expression/);
  assert.equal(reversed.applied, 2);
  assert.deepEqual(a.keys.map(k => [k.time,k.value,k.label]), [[1,100,3],[3,40,2],[4,0,1]]);
  assert.deepEqual(batch.events, ["begin","end","begin","end","begin","end"]);
  const curve = track();
  curve.keys[1].left = curve.keys[1].right = bezier;
  curve.keys[1].incoming[0].speed = -7;
  curve.keys[1].outgoing[0].speed = 5;
  install(timingFixture(layer(1,curve)).globals);
  const reference = curve.valueAtTime(2.75);
  assert.equal(apply("reverse",0).applied,1);
  assert.equal(curve.keys[1].incoming[0].speed,-5);
  assert.equal(curve.keys[1].outgoing[0].speed,7);
  assert.equal(apply("retime",50).applied,1);
  assert.equal(curve.keys[1].incoming[0].speed,-10);
  assert.ok(Math.abs(curve.valueAtTime(1.625) - reference) < 1e-8);
  const c = track([[1,0],[2,40],[3,100],[6,50,false]]);
  const sentinel = structuredClone(c.keys[3]);
  const run = timingFixture(layer(1,c));
  install(run.globals);
  assert.equal(apply("retime",200).applied, 1);
  assert.deepEqual(c.keys.map(k => k.time), [1,3,5,6]);
  assert.deepEqual(c.keys[3], sentinel);
  assert.equal(apply("hold",0).applied, 1);
  assert.equal(c.valueAtTime(2), 0);
  assert.equal(c.keys[0].left, linear);
  assert.deepEqual(c.keys[3], sentinel);
  assert.equal(apply("hold",0).unchanged, 1);
  assert.match(apply("reverse",0).message, /Hold/);
  assert.deepEqual(run.events, ["begin","end","begin","end"]);

  const d = track([[10.2/24,[0,1,0]],[12.8/24,[5,7,0]],[1,[10,15,0],false]],6413);
  const conflict = track([[1.2/24,1],[1/12,2,false],[2.1/24,3]]);
  const snap = timingFixture(layer(1,d), layer(2,conflict));
  install(snap.globals);
  assert.match(apply("snap",0).message, /Partial.*Collision/);
  d.keys.forEach((k,i) => assert.ok(Math.abs(k.time*24 - [10,13,24][i]) < 1e-10));
  assert.equal(apply("reverse",0).applied, 1);
  assert.deepEqual(d.keys[0].value, [5,7,0]);
  const saved = structuredClone(d.keys);
  const set = d.setValueAtKey;
  let once = true;
  d.setValueAtKey = (i,v) => { set(i,v); if (once) { once = false; throw Error("write"); } };
  assert.match(apply("retime",50).message, /Restored/);
  assert.deepEqual(d.keys, saved);
  d.setValueAtKey = () => { throw Error("persistent"); };
  assert.match(apply("retime",50).message, /Use one Undo/);
  assert.deepEqual(snap.events, ["begin","end","begin","end","begin","end","begin","end"]);
  const invalid = layer(3);
  invalid.newParameter = { hasMax: false };
  install(timingFixture(invalid).globals);
  assert.match(apply("fps",12).message, /Restored/);
  assert.equal(invalid.items.length,1);
  const protectedLayer = layer(4);
  protectedLayer.available = false;
  install(timingFixture(protectedLayer).globals);
  assert.match(apply("fps",12).message, /unavailable/);
  assert.equal(protectedLayer.items.length,1);
}
