/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-28
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Controlled layer fixtures exercise the emitted host. Native AE acceptance is separate.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anchorFixture } from "./anchor-fixture.mjs";

const read = path => readFileSync("dist/cep/" + path, "utf8");
const asset = read("main/index.html").match(/src="\.\.\/(assets\/[^"]+\.cjs)"/)[1];
const ui = read(asset);
const id = ui.match(/HTB-[a-f0-9]{12}/)?.[0];
assert.ok(id && ui.includes("setAnchorPoint"));
assert.ok(!ui.includes("Move anchor"));
const { globals, rows, events } = anchorFixture();
Object.assign(globalThis, globals, { $: {}, BridgeTalk: { appName: "aftereffects" } });
await import("../dist/cep/jsx/index.js");
const api = $["com.huoston.htoolbelt"];
assert.equal(api.hostBuild(), id);
assert.deepEqual(api.setAnchorPoint("bottom-center"), { applied: 3, message: "Applied to 3 layer(s)" });
assert.deepEqual(rows.map(row => row.anchor.value), [[40, 30], [90, 55], [20, 25], [0, 0]]);
assert.deepEqual(rows.map(row => row.position.value), [[85, 280], [190, 255], [120, 225], [100, 200]]);
assert.deepEqual(events.filter(e => !e.startsWith("read")), [
  "begin", "write ADBE Anchor Point", "write ADBE Position", "write ADBE Anchor Point",
  "write ADBE Position", "write ADBE Anchor Point", "write ADBE Position", "end",
]);
console.log("Generated Anchor checks passed", id, "3 selected layers, 1 untouched, 1 Undo group (fixtures)");
