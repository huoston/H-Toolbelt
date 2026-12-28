/**
 * Regression checks for ExtendScript host compatibility.
 *
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-27
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";

const guard = resolve("scripts/check-host-es3.mjs");

it("keeps compact and indented JSON output in the ExtendScript fallback", () => {
  const fallback = {};
  runInNewContext(readFileSync("src/jsx/lib/json2.js", "utf8"), { JSON: fallback });
  const value = { empty: [], nested: [{}, { keys: [0, 3, 4, 6] }] };
  for (const indent of [0, 2]) {
    expect((fallback as JSON).stringify(value, null, indent)).toBe(JSON.stringify(value, null, indent));
  }
});

const chain = "ungrouped conditional chain";
const original = "let width = spatial ? 0 : vt === PropertyValueType.OneD ? 1 : vt === PropertyValueType.TwoD ? 2 : 3;";
const fixtures = [
  { label: "flags the original width chain independently of let", source: original, error: chain },
  { label: "flags the emitted var chain", source: original.replace("let", "var"), error: chain },
  { label: "flags an ungrouped consequent", source: "a ? b ? c : d : e;", error: chain },
  { label: "outer grouping leaves a chain unsafe", source: "(a ? b : c ? d : e);", error: chain },
  { label: "accepts grouped branches and test", source: "(a ? b : c) ? (d ? e : f) : (g ? h : i);" },
  { label: "accepts simple conditionals", source: "var n = a ? 1 : 0;" },
  { label: "ignores chains in comments and strings", source: `"${original}"; /* ${original} */ // ${original}` },
  {
    label: "accepts explicit width branches",
    source: `var width = 3;
      if (spatial) { width = 0; }
      else if (vt === PropertyValueType.OneD) { width = 1; }
      else if (vt === PropertyValueType.TwoD) { width = 2; }`,
  },
  { label: "grouping cannot hide a forbidden static", source: "(Math).imul(1, 2);", error: "Math.imul" },
  { label: "grouping cannot hide a forbidden constructor", source: "new (Map)();", error: "new Map()" },
  { label: "grouping cannot hide a forbidden call", source: "(Set)();", error: "Set()" },
  {
    label: "rejects the regex reported at native host line 277",
    source: String.raw`var file = part("fileName").replace(/^.*[\\/]/, "");`,
    error: "unescaped / in regex literal",
  },
  {
    label: "accepts explicitly escaped slashes in regex literals",
    source: String.raw`var separator = /[\\\/]/;`,
  },
  {
    label: "ignores regex-like text in strings and comments",
    source: String.raw`var example = "/[\\\\/]/"; // /[\\/]/`,
  },
  {
    label: "accepts ordinary division",
    source: "var value = 6 / 2;",
  },
];

it.each(fixtures)("$label", ({ source, error }) => {
  mkdirSync("LOCAL_DIAGNOSTICS", { recursive: true });
  const root = mkdtempSync(resolve("LOCAL_DIAGNOSTICS", "htb-es3-regex-"));
  try {
    const bundle = join(root, "dist", "cep", "jsx");
    mkdirSync(bundle, { recursive: true });
    writeFileSync(join(bundle, "index.js"), source, "utf8");
    const result = spawnSync(process.execPath, [guard], {
      cwd: root,
      encoding: "utf8",
      timeout: 10000,
      windowsHide: true,
    });
    if (result.error) throw result.error;
    expect(result.signal).toBeNull();
    expect(result.status).toBe(error ? 1 : 0);
    if (error) expect(result.stderr).toContain(error);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
