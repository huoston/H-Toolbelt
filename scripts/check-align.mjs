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

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture } from "./align-fixture.mjs";

const read = path => readFileSync("dist/cep/" + path, "utf8");
const asset = read("main/index.html").match(/src="\.\.\/(assets\/[^"]+\.cjs)"/)[1];
const id = read(asset).match(/HTB-[a-f0-9]{12}/)?.[0];
assert.ok(id);
const f = fixture();
Object.assign(globalThis, f.globals, { $: {}, BridgeTalk: { appName: "aftereffects" } });
await import("../dist/cep/jsx/index.js");
const api = $["com.huoston.htoolbelt"];
assert.equal(api.hostBuild(), id);
const positions = () => f.positions.map(p => p.value);
assert.equal(api.alignLayers("left", "selection").applied, 2);
assert.deepEqual(positions(), [[20, 20], [20, 50], [20, 120], [160, 160]]);
assert.equal(api.alignLayers("left", "selection").unchanged, true);
assert.equal(api.distributeLayers("y", "comp").applied, 3);
assert.deepEqual(positions(), [[20, 5], [20, 100], [20, 195], [160, 160]]);
f.root.items.push(f.group("ADBE Vector Filter - Repeater"));
assert.match(api.alignLayers("right", "comp").message, /Repeater/);
assert.deepEqual(f.layerPosition.value, [0, 0]);
assert.deepEqual(f.events.filter(e => e === "begin" || e === "end"), ["begin", "end", "begin", "end"]);
console.log("Generated Align checks passed", id);
