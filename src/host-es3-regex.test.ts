/**
 * Regression checks for ExtendScript regex literal compatibility.
 *
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-27
 * Modified: 2026-12-27
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

const guard = resolve("scripts/check-host-es3.mjs");
const fixtures = [
  {
    label: "rejects the regex reported at native host line 277",
    source: String.raw`var file = part("fileName").replace(/^.*[\\/]/, "");`,
    rejected: true,
  },
  {
    label: "accepts explicitly escaped slashes in regex literals",
    source: String.raw`var separator = /[\\\/]/;`,
    rejected: false,
  },
  {
    label: "ignores regex-like text in strings and comments",
    source: String.raw`var example = "/[\\\\/]/"; // /[\\/]/`,
    rejected: false,
  },
  {
    label: "accepts ordinary division",
    source: "var value = 6 / 2;",
    rejected: false,
  },
];

it.each(fixtures)("$label", ({ source, rejected }) => {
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
    expect(result.status).toBe(rejected ? 1 : 0);
    if (rejected) {
      expect(result.stdout + result.stderr).toContain("unescaped / in regex literal");
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
