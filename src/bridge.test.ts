/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * Version: 0.2.0
 * Created: 2026-12-27
 * Modified: 2026-12-28
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { PENNER_PRESETS } from "./shared/penner";
import { toolResult } from "./js/main/toolResult";
import { afterEach, expect, it, vi } from "vitest";
import { buildInfo, csi, evalTS, initBolt } from "./js/lib/utils/bolt";
import { runAnchor } from "./js/main/tools/anchorAction";
import type { AnchorState } from "./js/main/tools/anchorAction";
import { ANCHOR_POINTS } from "./shared/anchor";
import { runTiming } from "./js/main/tools/timingAction";
import { layer, timingFixture, track } from "../scripts/timing-fixture.mjs";

const { engine, namespace } = vi.hoisted(() => ({
  engine: {} as Record<string, unknown>, namespace: "com.huoston.htoolbelt",
}));
vi.mock("./shared/shared", () => ({ ns: namespace, get buildId() { return engine.uiId || "HTB-test"; } }));
vi.mock("./js/lib/cep/csinterface", () => ({
  default: class {
    getSystemPath() { return "C:\\Test panel"; }
    evalScript(script: string, reply: (value: string) => void) {
      reply(runInNewContext(script, { $: engine }, { timeout: 1000 }));
    }
  },
}));
vi.mock("./js/lib/cep/vulcan", () => ({ default: class {} }));
vi.mock("./js/lib/cep/node", () => ({ fs: { existsSync: () => true } }));
vi.mock("./js/lib/utils/init-cep", () => ({ initializeCEP: vi.fn() }));
afterEach(() => {
  delete engine.uiId;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function anchorPanel() {
  vi.stubGlobal("window", { cep: {} });
  const setAnchorPoint = vi.fn(() => ({ applied: 2, message: "Applied to 2 layer(s); skipped 1: Camera" }));
  engine.evalFile = () => { engine[namespace] = { hostBuild: () => "HTB-test", setAnchorPoint }; };
  initBolt(false);
  const state: AnchorState = { point: ANCHOR_POINTS[4], busy: false, feedback: "", isError: false };
  return { state, setAnchorPoint };
}

it("keeps Timing edits behind one explicit action and never retries an unknown outcome", async () => {
  const source = readFileSync("src/js/main/tools/TimingPanel.svelte", "utf8");
  expect(source.match(/runTiming\(/g)).toHaveLength(1);
  expect(source).toContain("if (active && !invalid)");
  expect(source).not.toMatch(/\$effect|onMount|evalTS/);
  vi.useFakeTimers();
  anchorPanel();
  let reply!: (value: string) => void;
  const bridge = vi.spyOn(csi,"evalScript").mockImplementationOnce((_, cb) => { reply = cb; });
  const state = { busy: false, feedback: "", isError: false };
  const pending = runTiming(state,"fps",12.5);
  await vi.advanceTimersByTimeAsync(6000);
  expect(state.busy).toBe(true);
  expect(state.feedback).toContain("Outcome unknown");
  await runTiming(state,"snap",0);
  expect(bridge.mock.calls[0][0]).toContain('api.applyTiming("fps",12.5)');
  reply("invalid");
  await pending;
  expect(state.busy).toBe(false);
  expect(state.isError).toBe(true);
  await vi.advanceTimersByTimeAsync(6000);
  expect(bridge).toHaveBeenCalledTimes(1);
});

it("routes all Timing actions through the matching host", async () => {
  vi.stubGlobal("window", { cep: {} });
  const p = track([[1.01,0],[2,100]]);
  const { globals, events } = timingFixture(layer(1,p));
  if (import.meta.env.MODE === "penner") {
    const read = (path: string) => readFileSync("dist/cep/" + path, "utf8");
    const asset = read("main/index.html").match(/src="\.\.\/(assets\/[^"]+\.cjs)"/)![1];
    engine.uiId = read(asset).match(/HTB-[a-f0-9]{12}/)![0];
    engine.evalFile = () => runInNewContext(read("jsx/index.js"), {
      $: engine, BridgeTalk: { appName: "aftereffects" }, ...globals,
    }, { timeout: 1000 });
  } else {
    for (const [name,value] of Object.entries(globals)) vi.stubGlobal(name,value);
    const api = await import("./jsx/aeft/aeft");
    engine.evalFile = () => { engine[namespace] = api; };
  }
  initBolt(false);
  const bridge = vi.spyOn(csi, "evalScript");
  const state = { busy: false, feedback: "", isError: false };
  for (const op of ["fps","snap","reverse","retime","hold"] as const) {
    await runTiming(state,op,op === "retime" ? 200 : 12);
    expect(state.feedback).toContain("Applied 1");
  }
  expect(bridge).toHaveBeenCalledTimes(5);
  expect(events).toEqual(Array(5).fill(["begin","end"]).flat());
  expect(p.valueAtTime(2)).toBe(100);
  if (engine.uiId) console.log("Built Timing bridge passed", engine.uiId);
});

it.each(ANCHOR_POINTS)("sends just $id through the typed Anchor dispatcher", async point => {
  const { state, setAnchorPoint } = anchorPanel();
  expect(setAnchorPoint).not.toHaveBeenCalled();
  const pending = runAnchor(state, point);
  expect(state.busy).toBe(true);
  await runAnchor(state, ANCHOR_POINTS[0]);
  await pending;
  expect(setAnchorPoint.mock.calls).toEqual([[point.id]]);
  expect(state.point.id).toBe(point.id);
  expect(state.feedback).toBe("Applied to 2 layer(s); skipped 1: Camera");
  expect(state.busy).toBe(false);
});

it.each([
  ['{"applied":0,"message":"Anchor already at this point: skipped"}', false, "Anchor already at this point: skipped"],
  ['{"applied":0,"message":"No bounding box available"}', false, "No bounding box available"],
  ['{"applied":1}', true, "Invalid host response. Outcome unknown."],
  ["invalid JSON", true, "Unreadable host response. Outcome unknown."],
  ['{"name":"Error","message":"Host failed"}', true, "Host failed"],
] as const)("keeps the Anchor grid locked until the callback returns %s", async (raw, isError, feedback) => {
  vi.useFakeTimers();
  const { state, setAnchorPoint } = anchorPanel();
  vi.spyOn(console, "error").mockImplementation(() => {});
  let reply!: (value: string) => void;
  const bridge = vi.spyOn(csi, "evalScript").mockImplementationOnce((_, callback) => { reply = callback; });
  const pending = runAnchor(state, ANCHOR_POINTS[7]);
  await vi.advanceTimersByTimeAsync(6000);
  expect(state.feedback).toContain("Outcome unknown");
  expect(state.busy).toBe(true);
  await runAnchor(state, ANCHOR_POINTS[0]);
  expect(state.point.id).toBe("bottom-center");
  expect(bridge).toHaveBeenCalledTimes(1);
  reply(raw);
  await pending;
  expect(state.busy).toBe(false);
  expect(state.isError).toBe(isError);
  if (isError) expect(state.feedback).toContain(feedback);
  else expect(state.feedback).toBe(feedback);
  await vi.advanceTimersByTimeAsync(6000);
  expect(bridge).toHaveBeenCalledTimes(1);
  await runAnchor(state, ANCHOR_POINTS[0]);
  expect(setAnchorPoint.mock.calls).toEqual([["top-left"]]);
  expect(state.isError).toBe(false);
});

it("requires a fresh matching host and checks it again before Apply", async () => {
  vi.stubGlobal("window", { cep: {} });
  const api = {
    hostBuild: () => "HTB-test",
    inspectEasing: vi.fn(() => ({ ticket: 1, diagnostics: [], targets: [] })),
    applyEasing: vi.fn(),
    applyPenner: vi.fn(),
  };
  engine[namespace] = api;
  engine.evalFile = () => {};
  initBolt(false);
  await expect(evalTS("inspectEasing")).rejects.toThrow("not initialized");
  expect(api.inspectEasing).not.toHaveBeenCalled();
  engine.evalFile = (file: string) => {
    expect(file).toBe("C:/Test panel/jsx/index.js");
    engine[namespace] = api;
  };
  initBolt(false);
  expect((await evalTS("inspectEasing")).ticket).toBe(1);
  expect(buildInfo()).toBe("UI HTB-test · Host HTB-test");
  api.hostBuild = () => "HTB-other";
  await expect(evalTS("applyEasing", [.45,0,.55,1], "each", 1)).rejects.toMatchObject({
    message: expect.stringContaining("Host changed"),
  });
  expect(api.applyEasing).not.toHaveBeenCalled();
  await expect(evalTS("applyPenner", "back-out")).rejects.toMatchObject({
    message: expect.stringContaining("Host changed"),
  });
  expect(api.applyPenner).not.toHaveBeenCalled();
  initBolt(false);
  await expect(evalTS("inspectEasing")).rejects.toThrow("HTB-other");
});

it("routes composer inspection, edits and stage removal through the typed host bridge", async () => {
  vi.stubGlobal("window", { cep: {} });
  class CompItem {
    frameDuration = 1/30;
    selectedLayers = [{ name: "Ball", locked: false, selectedProperties: [prop] }];
  }
  const prop = {
    propertyType: 1, propertyValueType: 1, canSetExpression: true, expressionEnabled: false,
    expressionError: "", text: "", numKeys: 2, keyTime: (i: number) => i,
    valueAtTime: (time: number) => time,
    keyValue: (i: number) => i, keyInInterpolationType: () => 6613, keyOutInterpolationType: () => 6613,
    get expression() { return this.text; },
    set expression(value: string) { this.text = value; this.expressionEnabled = !!value; },
  };
  vi.stubGlobal("CompItem", CompItem);
  vi.stubGlobal("PropertyType", { PROPERTY: 1 });
  vi.stubGlobal("PropertyValueType", { OneD: 1 });
  vi.stubGlobal("KeyframeInterpolationType", { BEZIER: 6613, HOLD: 6614, LINEAR: 6612 });
  vi.stubGlobal("app", { project: { activeItem: new CompItem() }, beginUndoGroup() {}, endUndoGroup() {} });
  if (import.meta.env.MODE === "penner") {
    const read = (path: string) => readFileSync("dist/cep/" + path, "utf8");
    const asset = read("main/index.html").match(/src="\.\.\/(assets\/[^"]+\.cjs)"/)![1];
    engine.uiId = read(asset).match(/HTB-[a-f0-9]{12}/)![0];
    engine.evalFile = () => runInNewContext(read("jsx/index.js"), {
      $: engine, BridgeTalk: { appName: "aftereffects" }, CompItem, app,
      PropertyType, PropertyValueType, KeyframeInterpolationType,
    }, { timeout: 1000 });
  } else {
    const api = await import("./jsx/aeft/aeft");
    engine.evalFile = () => { engine[namespace] = api; };
  }
  initBolt(false);
  expect(await evalTS("inspectComposer")).toBe("No managed stage");
  for (const p of PENNER_PRESETS) {
    expect((await evalTS("applyPenner", p.id)).applied).toBe(1);
    expect(await evalTS("inspectComposer")).toBe("Penner (" + p.label + ")");
  }
  if (engine.uiId) console.log("Built Penner bridge passed", engine.uiId, "9 presets");
  expect((await evalTS("applyPenner", "back-in")).applied).toBe(1);
  expect((await evalTS("applyLoop", "continue", "out")).applied).toBe(1);
  expect((await evalTS("applyExpression", "elastic", .12, 2, 4)).applied).toBe(1);
  expect(await evalTS("inspectComposer")).toMatch(/Back In.*Elastic Medium.*Continue out/);
  expect((await evalTS("removePenner")).applied).toBe(1);
  expect((await evalTS("removeDynamics")).applied).toBe(1);
  expect((await evalTS("removeLoop")).applied).toBe(1);
  expect(prop.expression).toBe("");
});

it("waits for the Penner callback and rejects malformed edit results", async () => {
  vi.useFakeTimers();
  anchorPanel();
  const report = vi.fn();
  let reply!: (value: string) => void;
  const bridge = vi.spyOn(csi, "evalScript").mockImplementationOnce((_, callback) => { reply = callback; });
  const pending = toolResult(evalTS("applyPenner", "bounce-out"), report);
  await vi.advanceTimersByTimeAsync(6000);
  expect(report).toHaveBeenCalledWith(expect.stringContaining("Outcome unknown"));
  expect(bridge).toHaveBeenCalledTimes(1);
  reply('{"applied":1}');
  await expect(pending).rejects.toThrow("Invalid host response");
});

it("keeps mode, preset and selection changes separate from explicit Composer edits", () => {
  const panel = readFileSync("src/js/main/tools/ExpressionsPanel.svelte", "utf8");
  expect(panel.match(/evalTS\("applyPenner"/g)).toHaveLength(1);
  expect(panel).toContain('apply={() => between ? evalTS("applyPenner", curve.id)');
  expect(panel).not.toMatch(/\$effect|onchange|onMount/);
  expect(panel).toContain("penner(curve.id, i / 240)");
  const actions = readFileSync("src/js/main/tools/ComposerActions.svelte", "utf8");
  expect(actions).toContain("apply={() => run(apply)}");
  expect(actions).toContain("if (!active || editing) return");
  expect(actions).toContain("if (request === revision) feedback");
});
