/**
 * Tests for the telemetry contract: every schema-1 rule is rejected in
 * isolation, extra fields are refused, `class_code` is normalized, the `day`
 * window holds at its edges, and `toRows` maps fields verbatim.
 *
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.3.0
 * Created: 2026-12-01
 * Modified: 2026-12-01
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { describe, expect, it } from "vitest";
import { toRows, utcDay, validateTelemetryPayload } from "./telemetry";

const TODAY = "2026-12-01";

const minimal = (): Record<string, unknown> => ({
  schema: 1,
  install_id: "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b",
  day: TODAY,
  first_run_day: "2026-09-01",
  class_code: null,
  panel_version: "0.3.0",
  ae_version: "25.2",
  os: "win",
  events: [],
});

const full = (): Record<string, unknown> => ({
  ...minimal(),
  class_code: "VC2-07",
  os: "mac",
  ae_version: "24.6.1",
  events: [
    { tool: "easings", outcome: "applied", count: 3 },
    { tool: "easings", outcome: "refused", count: 1 },
    { tool: "loops", outcome: "error", count: 10000 },
  ],
});

const errorOf = (input: unknown): string | null => {
  const r = validateTelemetryPayload(input, TODAY);
  return r.ok ? null : r.error;
};

const withField = (key: string, value: unknown): Record<string, unknown> => ({ ...minimal(), [key]: value });
const withEvent = (ev: unknown): Record<string, unknown> => ({ ...minimal(), events: [ev] });
const okEvent = { tool: "easings", outcome: "applied", count: 1 };

describe("validateTelemetryPayload — accepts", () => {
  it("accepts a minimal payload (no events, null class_code)", () => {
    const r = validateTelemetryPayload(minimal(), TODAY);
    expect(r).toEqual({ ok: true, payload: minimal() });
  });

  it("accepts a full payload", () => {
    const r = validateTelemetryPayload(full(), TODAY);
    expect(r).toEqual({ ok: true, payload: full() });
  });

  it("normalizes class_code: trim + uppercase", () => {
    const r = validateTelemetryPayload(withField("class_code", " vc2-07 "), TODAY);
    expect(r.ok && r.payload.class_code).toBe("VC2-07");
  });

  it("normalizes a blank class_code to null", () => {
    const r = validateTelemetryPayload(withField("class_code", "   "), TODAY);
    expect(r.ok && r.payload.class_code).toBe(null);
  });

  it("accepts the day window edges: -14 and +1", () => {
    expect(errorOf({ ...minimal(), day: "2026-11-17", first_run_day: "2026-11-17" })).toBe(null);
    expect(errorOf({ ...minimal(), day: "2026-12-02" })).toBe(null);
  });

  it("accepts first_run_day equal to day and to the earliest allowed day", () => {
    expect(errorOf(withField("first_run_day", TODAY))).toBe(null);
    expect(errorOf(withField("first_run_day", "2026-01-01"))).toBe(null);
  });

  it("accepts exactly 64 events", () => {
    const events = Array.from({ length: 64 }, (_, i) => ({ tool: "tool-" + i, outcome: "applied", count: 1 }));
    expect(errorOf(withField("events", events))).toBe(null);
  });
});

describe("validateTelemetryPayload — rejects", () => {
  it.each([null, [], "x", 1])("non-object body %j", (body) => {
    expect(errorOf(body)).toBe("not_object");
  });

  it("an extra top-level field", () => {
    expect(errorOf(withField("user", "x"))).toBe("unknown_field");
  });

  it("a missing top-level field", () => {
    const p = minimal();
    delete p.class_code;
    expect(errorOf(p)).toBe("missing_field");
  });

  it("schema other than 1", () => {
    expect(errorOf(withField("schema", 2))).toBe("bad_schema");
    expect(errorOf(withField("schema", "1"))).toBe("bad_schema");
  });

  it.each([
    "3F2B8C1E-9A4D-4E6F-8B7A-1C2D3E4F5A6B", // uppercase
    "3f2b8c1e-9a4d-1e6f-8b7a-1c2d3e4f5a6b", // version 1
    "3f2b8c1e-9a4d-4e6f-cb7a-1c2d3e4f5a6b", // bad variant
    "not-a-uuid",
  ])("install_id %s", (id) => {
    expect(errorOf(withField("install_id", id))).toBe("bad_install_id");
  });

  it.each(["2026-12-1", "2026-02-30", "20261201", 20261201])("malformed day %j", (day) => {
    expect(errorOf(withField("day", day))).toBe("bad_day");
  });

  it("day outside the window: -15 and +2", () => {
    expect(errorOf({ ...minimal(), day: "2026-11-16", first_run_day: "2026-11-16" })).toBe("day_out_of_window");
    expect(errorOf(withField("day", "2026-12-03"))).toBe("day_out_of_window");
  });

  it("first_run_day malformed", () => {
    expect(errorOf(withField("first_run_day", "2026-13-01"))).toBe("bad_first_run_day");
  });

  it("first_run_day before 2026-01-01", () => {
    expect(errorOf(withField("first_run_day", "2025-12-31"))).toBe("bad_first_run_day");
  });

  it("first_run_day after day", () => {
    expect(errorOf(withField("first_run_day", "2026-12-02"))).toBe("bad_first_run_day");
  });

  it.each(["-VC2", "VC 2", "ABCDEFGHIJKLMNOPQ", "vc_2", 7])("class_code %j", (code) => {
    expect(errorOf(withField("class_code", code))).toBe("bad_class_code");
  });

  it.each(["0.3", "0.3.0-beta", "1000.0.0", 3])("panel_version %j", (v) => {
    expect(errorOf(withField("panel_version", v))).toBe("bad_panel_version");
  });

  it.each(["25", "25.2x64", "25.2.0.1", 25.2])("ae_version %j", (v) => {
    expect(errorOf(withField("ae_version", v))).toBe("bad_ae_version");
  });

  it.each(["linux", "WIN", null])("os %j", (os) => {
    expect(errorOf(withField("os", os))).toBe("bad_os");
  });

  it("events not an array", () => {
    expect(errorOf(withField("events", {}))).toBe("bad_events");
  });

  it("more than 64 events", () => {
    const events = Array.from({ length: 65 }, (_, i) => ({ tool: "tool-" + i, outcome: "applied", count: 1 }));
    expect(errorOf(withField("events", events))).toBe("too_many_events");
  });

  it("an event that is not an object", () => {
    expect(errorOf(withEvent("easings"))).toBe("bad_event");
  });

  it("an extra field inside an event", () => {
    expect(errorOf(withEvent({ ...okEvent, layer: "Logo" }))).toBe("event_unknown_field");
  });

  it("a missing field inside an event", () => {
    expect(errorOf(withEvent({ tool: "easings", outcome: "applied" }))).toBe("event_missing_field");
  });

  it.each(["Easings", "e", "1loops", "a".repeat(33), "ease_in"])("tool %j", (tool) => {
    expect(errorOf(withEvent({ ...okEvent, tool }))).toBe("bad_tool");
  });

  it("outcome outside the enum", () => {
    expect(errorOf(withEvent({ ...okEvent, outcome: "ok" }))).toBe("bad_outcome");
  });

  it.each([0, 10001, 1.5, "3", -1])("count %j", (count) => {
    expect(errorOf(withEvent({ ...okEvent, count }))).toBe("bad_count");
  });

  it("a duplicated (tool, outcome) pair", () => {
    expect(errorOf(withField("events", [okEvent, { ...okEvent, count: 2 }]))).toBe("duplicate_event");
  });

  it("never echoes input in the error code", () => {
    expect(errorOf(withField("install_id", "secret-path-C:/Users/x"))).not.toContain("secret");
  });
});

describe("toRows", () => {
  it("produces one install row and exactly N tool rows with verbatim fields", () => {
    const r = validateTelemetryPayload(full(), TODAY);
    if (!r.ok) throw new Error(r.error);
    const { installDay, toolRows } = toRows(r.payload, "2026-12-02");
    expect(installDay).toEqual({
      install_id: "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b",
      day: TODAY,
      first_run_day: "2026-09-01",
      class_code: "VC2-07",
      panel_version: "0.3.0",
      ae_version: "24.6.1",
      os: "mac",
      received_day: "2026-12-02",
    });
    expect(toolRows).toHaveLength(3);
    expect(toolRows).toEqual([
      { install_id: installDay.install_id, day: TODAY, tool: "easings", outcome: "applied", count: 3 },
      { install_id: installDay.install_id, day: TODAY, tool: "easings", outcome: "refused", count: 1 },
      { install_id: installDay.install_id, day: TODAY, tool: "loops", outcome: "error", count: 10000 },
    ]);
  });

  it("produces no tool rows for an empty event list", () => {
    const r = validateTelemetryPayload(minimal(), TODAY);
    if (!r.ok) throw new Error(r.error);
    expect(toRows(r.payload, TODAY).toolRows).toEqual([]);
  });
});

describe("utcDay", () => {
  it("formats the UTC calendar day", () => {
    expect(utcDay(new Date("2026-12-01T23:59:59.999Z"))).toBe("2026-12-01");
    expect(utcDay(new Date("2026-12-02T00:00:00.000Z"))).toBe("2026-12-02");
  });
});
