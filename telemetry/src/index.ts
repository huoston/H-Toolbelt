/**
 * Cloudflare Worker that ingests the H-Toolbelt anonymous daily-usage payload
 * at POST /v1/daily, validates it strictly against the shared contract and
 * upserts it into D1 in one atomic batch.
 *
 * Privacy by construction: the handler reads only the body and the dry-run
 * header. It never inspects connection metadata or client-identifying headers
 * and never logs; observability is disabled in wrangler.toml. A test in
 * src/shared/telemetry-privacy.test.ts enforces this on the source text.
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

import { TELEMETRY_MAX_BODY_BYTES, toRows, utcDay, validateTelemetryPayload } from "../../src/shared/telemetry";

interface Env {
  DB: D1Database;
}

const ROUTE = "/v1/daily";
const DRY_RUN_HEADER = "X-HTB-Dry-Run";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-HTB-Dry-Run",
  "Access-Control-Max-Age": "86400",
};

const UPSERT_INSTALL_DAY = `INSERT INTO install_days
  (install_id, day, first_run_day, class_code, panel_version, ae_version, os, received_day)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
  ON CONFLICT (install_id, day) DO UPDATE SET
    first_run_day = excluded.first_run_day,
    class_code    = excluded.class_code,
    panel_version = excluded.panel_version,
    ae_version    = excluded.ae_version,
    os            = excluded.os,
    received_day  = excluded.received_day`;

const UPSERT_TOOL_COUNT = `INSERT INTO tool_counts (install_id, day, tool, outcome, count)
  VALUES (?1, ?2, ?3, ?4, ?5)
  ON CONFLICT (install_id, day, tool, outcome) DO UPDATE SET count = excluded.count`;

const reply = (status: number, error?: string): Response =>
  error === undefined
    ? new Response(null, { status, headers: CORS_HEADERS })
    : new Response(JSON.stringify({ error }), {
        status,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });

const ingest = async (request: Request, env: Env): Promise<Response> => {
  const declared = Number(request.headers.get("Content-Length"));
  if (declared > TELEMETRY_MAX_BODY_BYTES) return reply(413);
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > TELEMETRY_MAX_BODY_BYTES) return reply(413);

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return reply(400, "bad_json");
  }

  const today = utcDay(new Date());
  const result = validateTelemetryPayload(parsed, today);
  if (!result.ok) return reply(400, result.error);

  if (request.headers.get(DRY_RUN_HEADER) === "1") return reply(204);

  const { installDay: d, toolRows } = toRows(result.payload, today);
  const statements = [
    env.DB.prepare(UPSERT_INSTALL_DAY).bind(
      d.install_id,
      d.day,
      d.first_run_day,
      d.class_code,
      d.panel_version,
      d.ae_version,
      d.os,
      d.received_day
    ),
    ...toolRows.map((t) => env.DB.prepare(UPSERT_TOOL_COUNT).bind(t.install_id, t.day, t.tool, t.outcome, t.count)),
  ];

  try {
    await env.DB.batch(statements);
  } catch {
    return reply(500, "storage");
  }
  return reply(204);
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname !== ROUTE) return new Response(null, { status: 404 });
    if (request.method === "OPTIONS") return reply(204);
    if (request.method === "POST") return ingest(request, env);
    return reply(405);
  },
} satisfies ExportedHandler<Env>;
