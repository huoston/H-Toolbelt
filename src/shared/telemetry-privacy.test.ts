/**
 * Privacy guard for the telemetry Worker: the source must never log or read
 * client-identifying request data, and Workers observability must stay off so
 * Cloudflare does not retain request logs on our behalf.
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

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { describe, expect, it } from "vitest";

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf-8");

const FORBIDDEN = [
  "console.",
  "CF-Connecting-IP",
  "X-Forwarded-For",
  "X-Real-IP",
  "True-Client-IP",
  "User-Agent",
  "request.cf",
];

describe("telemetry Worker privacy", () => {
  const source = read("../../telemetry/src/index.ts").toLowerCase();

  it.each(FORBIDDEN)("source never contains %s", (needle) => {
    expect(source).not.toContain(needle.toLowerCase());
  });

  it("wrangler.toml disables observability", () => {
    const lines = read("../../telemetry/wrangler.toml").split(/\r?\n/).map((l) => l.trim());
    const start = lines.indexOf("[observability]");
    expect(start).toBeGreaterThanOrEqual(0);
    const rest = lines.slice(start + 1);
    const end = rest.findIndex((l) => l.startsWith("["));
    const section = end < 0 ? rest : rest.slice(0, end);
    expect(section.some((l) => /^enabled\s*=\s*false$/.test(l))).toBe(true);
  });
});
