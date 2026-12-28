/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exerciseTiming } from "./timing-fixture.mjs";

const read = path => readFileSync("dist/cep/" + path, "utf8");
const asset = read("main/index.html").match(/src="\.\.\/(assets\/[^"]+\.cjs)"/)[1];
const ui = read(asset);
const id = ui.match(/HTB-[a-f0-9]{12}/)?.[0];
assert.ok(id && ui.includes("applyTiming"));
Object.assign(globalThis, { $: {}, BridgeTalk: { appName: "aftereffects" } });
await import("../dist/cep/jsx/index.js");
const api = $["com.huoston.htoolbelt"];
assert.equal(api.hostBuild(), id);
exerciseTiming(api.applyTiming, globals => Object.assign(globalThis, globals));
console.log("Generated Timing checks passed", id, asset, "jsx/index.js", "five operations, refusals and recovery (fixtures)");
