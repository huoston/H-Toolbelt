/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { expect, it } from "vitest";
import { planTiming } from "./timing";
import type { TimingKey } from "./timing";

function keys(...times: number[]): TimingKey[] {
  return times.map((time,i) => ({
    time, value: i, label: i, selected: true,
    incoming: { kind: "bezier", ease: [{ speed: 6+i, influence: 32+i }] },
    outgoing: { kind: "bezier", ease: [{ speed: -2-i, influence: 40+i }] },
  }));
}
const frame = 1001/30000;

it("snaps fractional-rate signed half ties toward the later frame", () => {
  const original = keys(...[-12.5,-1.5,0.5,10.2,12.8,20.4999].map(n => n*frame));
  const snapped = planTiming(original,"snap",0,frame,false);
  [-12,-1,1,10,13,20].forEach((n,i) => {
    expect(snapped[i].time/frame).toBeCloseTo(n,10);
    expect(snapped[i]).toEqual({ ...original[i], time: snapped[i].time });
  });
  expect(planTiming(snapped,"snap",0,frame,false)).toEqual(snapped);
});

it("checks the final occupancy including the frame tolerance", () => {
  expect(() => planTiming(keys(.1*frame,.4*frame),"snap",0,frame,false)).toThrow(/collapse/);
  const data = keys(.9*frame,1.00000001*frame);
  data[1].selected = false;
  expect(() => planTiming(data,"snap",0,frame,false)).toThrow(/Collision/);
  data[1].time = 1.01*frame;
  expect(planTiming(data,"snap",0,frame,false)[1]).toEqual(data[1]);
});

it.each(["reverse","retime"] as const)("requires an uninterrupted interval for %s", op => {
  const data = keys(1,2,3);
  data[1].selected = false;
  expect(() => planTiming(data,op,50,frame,false)).toThrow(/consecutive/);
  expect(() => planTiming(keys(1),op,50,frame,false)).toThrow(/consecutive/);
});

it("mirrors internal sides and leaves external handles at their boundaries", () => {
  const data = keys(1,2,4);
  data[0].outgoing.kind = "linear";
  const reversed = planTiming(data,"reverse",0,frame,false);
  expect(reversed.map(k => k.time)).toEqual([1,3,4]);
  expect(reversed[0].incoming).toEqual(data[0].incoming);
  expect(reversed[2].outgoing).toEqual(data[2].outgoing);
  expect(reversed[2].incoming.kind).toEqual("linear");
  expect(reversed[1].incoming.ease).toEqual([{ speed: 3, influence: 41 }]);
  expect(reversed[1].outgoing.ease).toEqual([{ speed: -7, influence: 33 }]);
  expect(planTiming(reversed,"reverse",0,frame,false)).toEqual(data);
});

it.each([50,100,200])("applies %i percent duration without scaling external sides", pct => {
  const data = keys(1,2,3,6);
  data[3].selected = false;
  const after = planTiming(data,"retime",pct,frame,false);
  expect(after[2].time).toBe(1+pct/50);
  expect(after[1].outgoing.ease[0].speed * (after[2].time - after[1].time)).toBe(-3);
  expect(after[1].incoming.ease[0].influence).toBe(33);
  expect(after[0].incoming).toEqual(data[0].incoming);
  expect(after[2].outgoing).toEqual(data[2].outgoing);
  expect(after[3]).toEqual(data[3]);
  if (pct === 100) expect(after).toEqual(data);
});

it.each([1e-9,250,300,1e300])("refuses unsafe duration %s", pct => {
  const data = keys(1,2,3,6);
  data[3].selected = false;
  expect(() => planTiming(data,"retime",pct,frame,false)).toThrow(/collapse|Collision|range/);
});
