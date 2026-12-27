/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { runInNewContext } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";
import { buildInfo, evalTS, initBolt } from "./js/lib/utils/bolt";

const { engine, namespace } = vi.hoisted(() => ({
  engine: {} as Record<string, unknown>, namespace: "com.huoston.htoolbelt",
}));
vi.mock("./shared/shared", () => ({ ns: namespace, buildId: "HTB-test" }));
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
afterEach(() => { vi.unstubAllGlobals(); });

it("requires a fresh matching host and checks it again before Apply", async () => {
  vi.stubGlobal("window", { cep: {} });
  const api = {
    hostBuild: () => "HTB-test",
    inspectEasing: vi.fn(() => ({ ticket: 1, diagnostics: [], targets: [] })),
    applyEasing: vi.fn(),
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
  initBolt(false);
  await expect(evalTS("inspectEasing")).rejects.toThrow("HTB-other");
});
