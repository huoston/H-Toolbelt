/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import type { EaseSide } from "./easing";

export type KeyOperation = "snap" | "reverse" | "retime" | "hold";
export type TimingOperation = "fps" | KeyOperation;

export function checkTiming(ok: boolean, reason: string) {
  if (!ok) throw new Error(reason);
}

export interface TimingSide {
  kind: "linear" | "bezier" | "hold";
  ease: EaseSide[];
}
export interface TimingKey {
  time: number;
  value: number | number[];
  selected: boolean;
  label: number | null;
  incoming: TimingSide;
  outgoing: TimingSide;
}

export function finiteNumber(value: number) {
  return typeof value === "number" && isFinite(value);
}

export function timeTolerance(frame: number) {
  if (!finiteNumber(frame) || frame <= 0) throw new Error("Invalid composition frame duration");
  return frame * 1e-6;
}

function scaled(side: TimingSide, factor: number): TimingSide {
  if (side.kind !== "bezier") return side;
  const ease: EaseSide[] = [];
  for (let i = 0; i < side.ease.length; i++) {
    const speed = side.ease[i].speed * factor;
    if (!finiteNumber(speed)) throw new Error("Unrepresentable temporal speed");
    ease.push({ speed, influence: side.ease[i].influence });
  }
  return { kind: side.kind, ease };
}

// Input is the entire property in time order. No mutation of the recovery snapshot.
export function planTiming(keys: TimingKey[], op: KeyOperation, amount: number, frame: number, spatial: boolean) {
  const tolerance = timeTolerance(frame);
  let first = -1, last = -1, count = 0;
  for (let i = 0; i < keys.length; i++) {
    if (!keys[i].selected) continue;
    if (first < 0) first = i;
    last = i;
    count++;
  }
  if (!count) throw new Error("Select individual keyframes");
  const interval = op === "retime" || op === "reverse";
  if (interval && (count < 2 || last - first + 1 !== count))
    throw new Error("Select at least two consecutive keys");
  if (op === "retime" && (!finiteNumber(amount) || amount <= 0))
    throw new Error("Duration percentage must be positive and finite");
  const start = keys[first].time, end = keys[last].time;
  const result = keys.slice(0);
  for (let i = first; i <= last; i++) {
    if (!keys[i].selected) continue;
    const k = op === "reverse" ? keys[last - (i - first)] : keys[i];
    let time = k.time, incoming = k.incoming, outgoing = k.outgoing;
    if (op === "snap") {
      const units = time / frame;
      // Round half up, including negative times. Allow for division noise at a tie.
      time = Math.floor(units + 0.5 + Math.abs(units) * 4e-16) * frame;
    } else if (op === "hold") {
      outgoing = { kind: "hold", ease: outgoing.ease };
    } else if (op === "reverse") {
      if (incoming.kind === "hold" || outgoing.kind === "hold")
        throw new Error("Cannot reverse Hold interpolation");
      time = start + (end - k.time);
      // Spatial velocity is path speed. Component derivatives change sign.
      const sign = spatial ? 1 : -1;
      incoming = i === first ? keys[first].incoming : scaled(k.outgoing, sign);
      outgoing = i === last ? keys[last].outgoing : scaled(k.incoming, sign);
    } else if (op === "retime" && amount !== 100) {
      time = start + (k.time - start) * (amount / 100);
      if (i > first) incoming = scaled(incoming, 100 / amount);
      if (i < last) outgoing = scaled(outgoing, 100 / amount);
    }
    if (!finiteNumber(time) || Math.abs(time) > 10800)
      throw new Error("Destination outside the supported ±3 hour range");
    if (Math.abs(time - keys[i].time) <= tolerance) time = keys[i].time;
    result[i] = { time, value: k.value, selected: true, label: k.label, incoming, outgoing };
  }
  // Check final occupancy only. Retime must also leave external keys outside the run.
  if (op === "snap") result.sort((a, b) => a.time - b.time);
  for (let i = 1; i < result.length; i++) {
    const a = result[i - 1], b = result[i];
    if (b.time - a.time <= 2 * tolerance) {
      if (a.selected && b.selected) throw new Error("Selected keys collapse at the destination");
      throw new Error("Collision with or crossing of an unselected key");
    }
  }
  return result;
}
