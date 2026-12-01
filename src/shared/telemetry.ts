/**
 * Telemetry contract shared by the panel (sender) and the ingest Worker
 * (receiver): the exact shape of the anonymous daily-usage payload, its strict
 * validator, and the mapping to the D1 rows the Worker stores.
 *
 * THE CONTRACT IS THE PRIVACY BOUNDARY. The validator accepts exactly the fields
 * listed here and rejects any other key, at the top level and inside each event.
 * A future client that accidentally attaches extra data (a path, a name, a
 * project) is refused by the server instead of silently stored.
 *
 * Error codes are short fixed English strings and never echo the input, so a
 * rejected payload cannot leak its contents through the response either.
 *
 * Pure module: no DOM, no Workers API, no Node. Imported by the panel UI and by
 * `telemetry/src/index.ts`; never by the ExtendScript host.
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

/** Payload schema version this contract describes. */
export const TELEMETRY_SCHEMA_VERSION = 1;

/** Ingest URL of the deployed Worker (telemetry/). */
export const TELEMETRY_ENDPOINT = "https://htb-telemetry.aria-research.workers.dev/v1/daily";

/** Raw request bodies above this size are refused before parsing. */
export const TELEMETRY_MAX_BODY_BYTES = 8192;

/** Most events one daily payload may carry. */
export const TELEMETRY_MAX_EVENTS = 64;
/** Smallest per-event count; zero-count events are simply not sent. */
export const TELEMETRY_MIN_COUNT = 1;
/** Largest per-event count for one day. */
export const TELEMETRY_MAX_COUNT = 10000;
/** How many days in the past `day` may lie (late, queued uploads). */
export const TELEMETRY_DAY_PAST_WINDOW = 14;
/** How many days in the future `day` may lie (client clock / time zone skew). */
export const TELEMETRY_DAY_FUTURE_WINDOW = 1;
/** No install can predate the telemetry feature. */
export const TELEMETRY_EARLIEST_FIRST_RUN_DAY = "2026-01-01";

export type TelemetryOutcome = "applied" | "refused" | "error";
export type TelemetryOs = "win" | "mac";

/** One tool's total for the day, for one outcome. */
export interface TelemetryEvent {
  tool: string;
  outcome: TelemetryOutcome;
  count: number;
}

/** The whole daily payload. Nothing outside these fields is ever accepted. */
export interface TelemetryPayload {
  schema: typeof TELEMETRY_SCHEMA_VERSION;
  install_id: string;
  day: string;
  first_run_day: string;
  class_code: string | null;
  panel_version: string;
  ae_version: string;
  os: TelemetryOs;
  events: TelemetryEvent[];
}

/** One row of `install_days`. */
export interface InstallDayRow {
  install_id: string;
  day: string;
  first_run_day: string;
  class_code: string | null;
  panel_version: string;
  ae_version: string;
  os: TelemetryOs;
  received_day: string;
}

/** One row of `tool_counts`. */
export interface ToolCountRow {
  install_id: string;
  day: string;
  tool: string;
  outcome: TelemetryOutcome;
  count: number;
}

export type TelemetryValidation =
  | { ok: true; payload: TelemetryPayload }
  | { ok: false; error: string };

const PAYLOAD_FIELDS = [
  "schema",
  "install_id",
  "day",
  "first_run_day",
  "class_code",
  "panel_version",
  "ae_version",
  "os",
  "events",
];
const EVENT_FIELDS = ["tool", "outcome", "count"];
const OUTCOMES: readonly string[] = ["applied", "refused", "error"];
const OSES: readonly string[] = ["win", "mac"];

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLASS_CODE_RE = /^[A-Z0-9][A-Z0-9-]{0,15}$/;
const PANEL_VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const AE_VERSION_RE = /^\d{1,3}\.\d{1,3}(\.\d{1,3})?$/;
const TOOL_RE = /^[a-z][a-z0-9-]{1,31}$/;

const MS_PER_DAY = 86400000;

/** `YYYY-MM-DD` of the given instant, in UTC. */
export const utcDay = (date: Date): string => date.toISOString().slice(0, 10);

/** Days since the epoch for a real calendar `YYYY-MM-DD`, or null (rejects 2026-02-30). */
const dayNumber = (value: unknown): number | null => {
  if (typeof value !== "string") return null;
  const m = DAY_RE.exec(value);
  if (!m) return null;
  // via getTime(): the root build also loads ExtendScript types, where Date.UTC is typed as Date
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (utcDay(date) !== value) return null;
  return date.getTime() / MS_PER_DAY;
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** null when the key set is exactly `fields`, else the error code. */
const checkKeys = (obj: Record<string, unknown>, fields: string[], prefix: string): string | null => {
  const keys = Object.keys(obj);
  for (const k of keys) if (fields.indexOf(k) < 0) return prefix + "unknown_field";
  if (keys.length !== fields.length) return prefix + "missing_field";
  return null;
};

const matches = (v: unknown, re: RegExp): v is string => typeof v === "string" && re.test(v);

/**
 * Validate an untrusted parsed body against schema 1.
 * `todayUtc` is the receiver's current UTC day, used for the `day` window.
 * On success the payload is a fresh object holding only contract fields, with
 * `class_code` normalized (trim + uppercase, empty → null).
 */
export const validateTelemetryPayload = (input: unknown, todayUtc: string): TelemetryValidation => {
  const fail = (error: string): TelemetryValidation => ({ ok: false, error });

  if (!isPlainObject(input)) return fail("not_object");
  const keyError = checkKeys(input, PAYLOAD_FIELDS, "");
  if (keyError) return fail(keyError);

  if (input.schema !== TELEMETRY_SCHEMA_VERSION) return fail("bad_schema");
  if (!matches(input.install_id, UUID_V4_RE)) return fail("bad_install_id");

  const today = dayNumber(todayUtc);
  const day = dayNumber(input.day);
  if (today === null || day === null) return fail("bad_day");
  if (day < today - TELEMETRY_DAY_PAST_WINDOW || day > today + TELEMETRY_DAY_FUTURE_WINDOW) {
    return fail("day_out_of_window");
  }

  const firstRun = dayNumber(input.first_run_day);
  const earliest = dayNumber(TELEMETRY_EARLIEST_FIRST_RUN_DAY) as number;
  if (firstRun === null || firstRun < earliest || firstRun > day) return fail("bad_first_run_day");

  let classCode: string | null;
  if (input.class_code === null) {
    classCode = null;
  } else if (typeof input.class_code === "string") {
    const normalized = input.class_code.trim().toUpperCase();
    if (normalized === "") classCode = null;
    else if (CLASS_CODE_RE.test(normalized)) classCode = normalized;
    else return fail("bad_class_code");
  } else {
    return fail("bad_class_code");
  }

  if (!matches(input.panel_version, PANEL_VERSION_RE)) return fail("bad_panel_version");
  if (!matches(input.ae_version, AE_VERSION_RE)) return fail("bad_ae_version");
  if (typeof input.os !== "string" || OSES.indexOf(input.os) < 0) return fail("bad_os");

  if (!Array.isArray(input.events)) return fail("bad_events");
  if (input.events.length > TELEMETRY_MAX_EVENTS) return fail("too_many_events");

  const events: TelemetryEvent[] = [];
  const seen = new Set<string>();
  for (const ev of input.events as unknown[]) {
    if (!isPlainObject(ev)) return fail("bad_event");
    const evKeyError = checkKeys(ev, EVENT_FIELDS, "event_");
    if (evKeyError) return fail(evKeyError);
    if (!matches(ev.tool, TOOL_RE)) return fail("bad_tool");
    if (typeof ev.outcome !== "string" || OUTCOMES.indexOf(ev.outcome) < 0) return fail("bad_outcome");
    const count = ev.count;
    if (
      typeof count !== "number" ||
      !Number.isInteger(count) ||
      count < TELEMETRY_MIN_COUNT ||
      count > TELEMETRY_MAX_COUNT
    ) {
      return fail("bad_count");
    }
    const key = ev.tool + " " + ev.outcome; // tool names cannot contain a space
    if (seen.has(key)) return fail("duplicate_event");
    seen.add(key);
    events.push({ tool: ev.tool, outcome: ev.outcome as TelemetryOutcome, count });
  }

  return {
    ok: true,
    payload: {
      schema: TELEMETRY_SCHEMA_VERSION,
      install_id: input.install_id,
      day: input.day as string,
      first_run_day: input.first_run_day as string,
      class_code: classCode,
      panel_version: input.panel_version,
      ae_version: input.ae_version,
      os: input.os as TelemetryOs,
      events,
    },
  };
};

/** Map a validated payload 1:1 onto the D1 rows: one install-day, one row per event. */
export const toRows = (
  payload: TelemetryPayload,
  receivedDayUtc: string
): { installDay: InstallDayRow; toolRows: ToolCountRow[] } => ({
  installDay: {
    install_id: payload.install_id,
    day: payload.day,
    first_run_day: payload.first_run_day,
    class_code: payload.class_code,
    panel_version: payload.panel_version,
    ae_version: payload.ae_version,
    os: payload.os,
    received_day: receivedDayUtc,
  },
  toolRows: payload.events.map((ev) => ({
    install_id: payload.install_id,
    day: payload.day,
    tool: ev.tool,
    outcome: ev.outcome,
    count: ev.count,
  })),
});
