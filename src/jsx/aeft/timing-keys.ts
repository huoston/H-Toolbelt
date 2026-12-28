/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { checkTiming, finiteNumber, planTiming, timeTolerance } from "../../shared/timing";
import type { KeyOperation, TimingKey, TimingSide } from "../../shared/timing";
import { targetIdentity } from "./easing";

function readValue(value: any, width: number): TimingKey["value"] {
  if (width === 1) {
    checkTiming(finiteNumber(value), "Unreadable scalar");
    return value;
  }
  checkTiming(value && value.length === width, "Unexpected component count");
  const copy: number[] = [];
  for (let i = 0; i < width; i++) {
    checkTiming(finiteNumber(value[i]), "Unreadable component");
    copy.push(value[i]);
  }
  return copy;
}

function readSide(type: KeyframeInterpolationType, data: KeyframeEase[], width: number): TimingSide {
  let kind: TimingSide["kind"];
  if (type === KeyframeInterpolationType.LINEAR) kind = "linear";
  else if (type === KeyframeInterpolationType.BEZIER) kind = "bezier";
  else if (type === KeyframeInterpolationType.HOLD) kind = "hold";
  else throw new Error("Unknown interpolation");
  checkTiming(data && data.length === width, "Unreadable temporal ease");
  const ease: TimingSide["ease"] = [];
  for (let i = 0; i < width; i++) {
    const speed = data[i].speed, influence = data[i].influence;
    checkTiming(finiteNumber(speed) && finiteNumber(influence) && influence >= 0.1 && influence <= 100,
      "Invalid temporal ease");
    ease.push({ speed, influence });
  }
  return { kind, ease };
}

function geometry(p: Property, i: number, width: number) {
  checkTiming(p.keyRoving(i) === false, "Roving Position");
  checkTiming(p.keySpatialAutoBezier(i) === false && p.keySpatialContinuous(i) === false,
    "Automatic or continuous Position path");
  const a = p.keyInSpatialTangent(i), b = p.keyOutSpatialTangent(i);
  checkTiming(a.length === width && b.length === width, "Unreadable Position tangents");
  for (let d = 0; d < width; d++) checkTiming(a[d] === 0 && b[d] === 0, "Curved Position path");
}

function snapshot(layer: Layer, p: Property) {
  checkTiming(p.matchName !== "ADBE Time Remapping", "Time Remap is unsupported");
  const t = p.propertyValueType;
  const spatial = t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL;
  let width = 0;
  if (t === PropertyValueType.OneD) width = 1;
  else if (t === PropertyValueType.TwoD || t === PropertyValueType.TwoD_SPATIAL) width = 2;
  else if (t === PropertyValueType.ThreeD || t === PropertyValueType.ThreeD_SPATIAL) width = 3;
  else if (t === PropertyValueType.MARKER) throw new Error("Markers are unsupported");
  else if (t === PropertyValueType.SHAPE) throw new Error("Shape paths are unsupported");
  else if (t === PropertyValueType.TEXT_DOCUMENT) throw new Error("Text documents are unsupported");
  else throw new Error("Unsupported numeric or custom property type");
  checkTiming(p.canVaryOverTime === true, "Property cannot be keyed");
  checkTiming(p.expression === "" && p.expressionEnabled === false, "Expression present or unreadable");
  if (spatial) {
    checkTiming(p.matchName === "ADBE Position" && p.propertyDepth === 2 &&
      p.propertyGroup(1).matchName === "ADBE Transform Group" && (layer as AVLayer).threeDLayer === false &&
      p.isSpatial === true && p.isSeparationLeader === true && p.dimensionsSeparated === false,
      "Only combined Position on 2D layers is supported for spatial keys");
  }
  const total = p.numKeys, indices = p.selectedKeys.slice(0).sort((a, b) => a - b);
  checkTiming(finiteNumber(total) && total >= indices.length && Math.floor(total) === total,
    "Invalid key count");
  const labels = typeof p.keyLabel !== "undefined";
  checkTiming(labels === (typeof p.setLabelAtKey !== "undefined") && (!labels || typeof p.setLabelAtKey === "function"),
    "Cannot restore key labels");
  const keys: TimingKey[] = [];
  let selectedCount = 0;
  const channels = spatial ? 1 : width;
  for (let i = 1; i <= total; i++) {
    const time = p.keyTime(i), value = readValue(p.keyValue(i), width);
    checkTiming(finiteNumber(time) && (!keys.length || keys[i - 2].time < time), "Invalid key times");
    const selected = p.keySelected(i);
    checkTiming(selected === (indices[selectedCount] === i), "Key selection changed");
    if (selected) selectedCount++;
    if (spatial) {
      geometry(p, i, width);
      if (width === 3 && keys.length)
        checkTiming((value as number[])[2] === (keys[0].value as number[])[2], "Position Z changes");
    }
    // These flags and zero tangents are invariants of every supported snapshot.
    checkTiming(p.keyTemporalAutoBezier(i) === false && p.keyTemporalContinuous(i) === false,
      "Automatic or linked temporal handles");
    const label = labels ? p.keyLabel(i) : null;
    if (labels) checkTiming(finiteNumber(label!) && label! >= 0 && label! <= 16 &&
      Math.floor(label!) === label, "Unreadable key label");
    keys.push({ time, value, selected, label,
      incoming: readSide(p.keyInInterpolationType(i), p.keyInTemporalEase(i), channels),
      outgoing: readSide(p.keyOutInterpolationType(i), p.keyOutTemporalEase(i), channels) });
  }
  checkTiming(selectedCount === indices.length, "Invalid selected indices");
  return { keys, width, spatial };
}

function sameSide(a: TimingSide, b: TimingSide) {
  if (a.kind !== b.kind) return false;
  // Linear speeds are derived from neighboring keys. Hold has no active ease.
  if (a.kind !== "bezier") return true;
  for (let i = 0; i < b.ease.length; i++) {
    const x = a.ease[i], y = b.ease[i];
    if (!x || Math.abs(x.speed - y.speed) > 1e-5 * Math.max(1, Math.abs(y.speed)) ||
      Math.abs(x.influence - y.influence) > 1e-4) return false;
  }
  return true;
}

function verifyKeys(actual: TimingKey[], expected: TimingKey[], tolerance: number) {
  checkTiming(actual.length === expected.length, "Key count changed");
  for (let i = 0; i < expected.length; i++) {
    const a = actual[i], b = expected[i];
    checkTiming(Math.abs(a.time - b.time) <= tolerance && a.label === b.label && a.selected === b.selected &&
      JSON.stringify([a.value]) === JSON.stringify([b.value]) &&
      sameSide(a.incoming, b.incoming) && sameSide(a.outgoing, b.outgoing), "Readback mismatch at key " + (i + 1));
  }
}

function interpolation(side: TimingSide) {
  if (side.kind === "hold") return KeyframeInterpolationType.HOLD;
  if (side.kind === "bezier") return KeyframeInterpolationType.BEZIER;
  return KeyframeInterpolationType.LINEAR;
}

function handles(side: TimingSide) {
  const result: KeyframeEase[] = [];
  for (let i = 0; i < side.ease.length; i++) {
    const e = side.ease[i];
    result.push(new KeyframeEase(e.speed, e.influence));
  }
  // The native overloads use tuples. Width was checked against PropertyValueType.
  return result as [KeyframeEase];
}

function restoreMetadata(p: Property, i: number, key: TimingKey, spatial: boolean) {
  if (spatial) {
    if (p.keyRoving(i)) p.setRovingAtKey(i, false);
    if (p.keySpatialAutoBezier(i)) p.setSpatialAutoBezierAtKey(i, false);
    if (p.keySpatialContinuous(i)) p.setSpatialContinuousAtKey(i, false);
    if ((key.value as number[]).length === 3) p.setSpatialTangentsAtKey(i, [0,0,0], [0,0,0]);
    else p.setSpatialTangentsAtKey(i, [0,0], [0,0]);
  }
  const left = interpolation(key.incoming), right = interpolation(key.outgoing);
  p.setInterpolationTypeAtKey(i, left, right);
  if (p.keyTemporalAutoBezier(i)) p.setTemporalAutoBezierAtKey(i, false);
  if (p.keyTemporalContinuous(i)) p.setTemporalContinuousAtKey(i, false);
  if (key.incoming.kind === "bezier" || key.outgoing.kind === "bezier") {
    p.setTemporalEaseAtKey(i, handles(key.incoming), handles(key.outgoing));
    if (p.keyInInterpolationType(i) !== left || p.keyOutInterpolationType(i) !== right)
      p.setInterpolationTypeAtKey(i, left, right);
  }
  if (key.label !== null && p.keyLabel(i) !== key.label) p.setLabelAtKey(i, key.label);
}

// Keep occupied slots. Remove obsolete times backwards, then insert missing times
// forwards so final indices are stable before restoring handles and selection.
function reconcile(p: Property, keys: TimingKey[], tolerance: number, spatial: boolean, recovery: boolean) {
  let j = keys.length - 1;
  for (let i = p.numKeys; i >= 1; i--) {
    const time = p.keyTime(i);
    checkTiming(finiteNumber(time), "Unreadable time during relocation");
    while (j >= 0 && keys[j].time > time + tolerance) j--;
    if (j < 0 || Math.abs(keys[j].time - time) > tolerance) {
      if (!recovery) checkTiming(p.keySelected(i) === true, "Unexpected unselected key");
      p.removeKey(i);
    }
  }
  for (let i = 1; i <= keys.length; i++) {
    const k = keys[i - 1];
    if (i > p.numKeys || p.keyTime(i) > k.time + tolerance) {
      const count = p.numKeys;
      checkTiming(p.addKey(k.time) === i && p.numKeys === count + 1, "Could not insert a distinct key");
    }
    checkTiming(Math.abs(p.keyTime(i) - k.time) <= tolerance, "Unrepresentable key time");
    if ((recovery || k.selected) && JSON.stringify([p.keyValue(i)]) !== JSON.stringify([k.value]))
      p.setValueAtKey(i, k.value);
  }
  for (let i = 1; i <= keys.length; i++) {
    const k = keys[i - 1];
    if (k.selected || recovery) restoreMetadata(p, i, k, spatial);
    if (p.keySelected(i) !== k.selected) p.setSelectedAtKey(i, k.selected);
  }
}

function probes(p: Property, before: TimingKey[], after: TimingKey[], width: number, op: KeyOperation) {
  const samples: { time: number; value: TimingKey["value"] }[] = [];
  if (op !== "reverse" && op !== "retime") return samples;
  let start = 0, end = before.length - 1;
  while (!before[start].selected) start++;
  while (!before[end].selected) end--;
  for (let i = start; i < end; i++) {
    const j = op === "reverse" ? end - (i - start) : i;
    const next = op === "reverse" ? j - 1 : j + 1;
    for (let q = 1; q <= 3; q++) {
      const t = before[i].time + (before[i+1].time - before[i].time) * q / 4;
      samples.push({ time: after[j].time + (after[next].time - after[j].time) * q / 4,
        value: readValue(p.valueAtTime(t, true), width) });
    }
  }
  return samples;
}

function verifySample(a: number | number[], b: number | number[]) {
  if (typeof a === "number" && typeof b === "number") {
    checkTiming(Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b)), "Sampled motion changed");
  } else if (typeof a !== "number" && typeof b !== "number") {
    for (let i = 0; i < b.length; i++) verifySample(a[i], b[i]);
  } else throw new Error("Sample dimensions changed");
}

export function keyPlan(comp: CompItem, layer: Layer, original: Property, op: KeyOperation, amount: number) {
  const identity = targetIdentity(comp, layer, original), frame = comp.frameDuration;
  checkTiming(!!identity, "Stable target IDs unavailable");
  const tolerance = timeTolerance(frame);
  const before = snapshot(layer, original);
  const after = planTiming(before.keys, op, amount, frame, before.spatial);
  if (JSON.stringify(before.keys) === JSON.stringify(after)) return null;
  for (let i = 1; i < before.keys.length; i++)
    checkTiming(before.keys[i].time - before.keys[i-1].time > 2 * tolerance, "Original times too close to restore");
  const setters: unknown[] = [original.addKey, original.removeKey, original.setValueAtKey,
    original.setSelectedAtKey, original.setTemporalEaseAtKey, original.setInterpolationTypeAtKey,
    original.setTemporalAutoBezierAtKey, original.setTemporalContinuousAtKey];
  if (before.spatial) setters.push(original.setRovingAtKey, original.setSpatialTangentsAtKey,
    original.setSpatialAutoBezierAtKey, original.setSpatialContinuousAtKey);
  for (let i = 0; i < setters.length; i++)
    checkTiming(typeof setters[i] === "function", "Cannot restore key metadata");
  if (op === "hold") checkTiming(original.isInterpolationTypeValid(KeyframeInterpolationType.HOLD) === true,
    "Hold interpolation unavailable");
  const samples = probes(original, before.keys, after, before.width, op);
  return (current: CompItem, owner: Layer) => {
    checkTiming(current.frameDuration === frame && targetIdentity(comp, layer, original) === identity,
      "Original target changed");
    const props = owner.selectedProperties;
    let found: Property | null = null;
    for (let i = 0; i < props.length; i++) {
      const candidate = props[i] as Property;
      if (candidate.propertyType === PropertyType.PROPERTY && targetIdentity(current, owner, candidate) === identity)
        found = candidate;
    }
    if (!found) throw new Error("Property selection changed");
    const p = found;
    checkTiming(JSON.stringify(snapshot(owner, p)) === JSON.stringify(before), "Selection or key data changed");
    return {
      write() {
        if (op === "hold") {
          for (let i = 0; i < after.length; i++) {
            if (after[i].selected && before.keys[i].outgoing.kind !== "hold")
              p.setInterpolationTypeAtKey(i + 1, interpolation(after[i].incoming), KeyframeInterpolationType.HOLD);
          }
        } else reconcile(p, after, tolerance, before.spatial, false);
        verifyKeys(snapshot(owner, p).keys, after, tolerance);
        for (let i = 0; i < samples.length; i++)
          verifySample(readValue(p.valueAtTime(samples[i].time, true), before.width), samples[i].value);
      },
      recover() {
        reconcile(p, before.keys, tolerance, before.spatial, true);
        verifyKeys(snapshot(owner, p).keys, before.keys, tolerance);
      },
    };
  };
}
