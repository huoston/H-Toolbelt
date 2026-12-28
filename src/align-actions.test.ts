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

import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { ALIGN_MODES, DISTRIBUTE_AXES } from "./shared/align";
import { runAlign } from "./js/main/tools/alignAction";
import type { AlignState } from "./js/main/tools/alignAction";

const request = vi.hoisted(() => vi.fn());
vi.mock("./js/lib/utils/bolt", () => ({ evalTS: request }));

afterEach(() => {
  vi.useRealTimers();
  request.mockReset();
});

function initial(): AlignState {
  return { reference: "comp", feedback: "", isError: false, busy: false };
}

it.each([...ALIGN_MODES, ...DISTRIBUTE_AXES])("dispatches $id once with the captured reference", async ({ id }) => {
  const state = initial();
  state.reference = "selection";
  request.mockResolvedValue({ applied: 0, unchanged: true, message: "Already in place." });
  const pending = runAlign(state, id);
  expect(state.busy).toBe(true);
  await runAlign(state, "bottom");
  await pending;
  expect(request.mock.calls).toEqual([[id === "x" || id === "y" ? "distributeLayers" : "alignLayers", id, "selection"]]);
  expect(state.busy).toBe(false);
  expect(state.isError).toBe(false);
});

it("holds the lock through an unknown outcome and accepts the eventual reply", async () => {
  vi.useFakeTimers();
  const state = initial();
  let reply!: (value: unknown) => void;
  request.mockReturnValue(new Promise(resolve => { reply = resolve; }));
  const pending = runAlign(state, "hcenter");
  vi.advanceTimersByTime(6000);
  expect(state.feedback).toContain("Outcome unknown");
  await runAlign(state, "vcenter");
  expect(request).toHaveBeenCalledTimes(1);
  reply({ applied: 1, message: "Aligned" });
  await pending;
  request.mockResolvedValue({ applied: 0, message: "Unsupported filter" });
  await runAlign(state, "vcenter");
  expect(request.mock.calls).toEqual([["alignLayers", "hcenter", "comp"], ["alignLayers", "vcenter", "comp"]]);
  expect(state.isError).toBe(true);
});

it("binds Align and Anchor edits only to action clicks and leaves other workspaces explicit", () => {
  const panel = (name: string) => readFileSync("src/js/main/tools/" + name + ".svelte", "utf8");
  const source = panel("AlignPanel");
  expect(source.match(/runAlign\(/g)).toHaveLength(2);
  for (const item of ["mode", "axis"]) {
    expect(source).toContain("onclick={() => runAlign(state, " + item + ".id)}");
  }
  expect(source).toContain('onclick={() => { state.reference = target.id; state.feedback = ""; }}');
  expect(source.match(/aria-pressed/g)).toHaveLength(1);
  expect(source).not.toMatch(/\$effect|onMount|evalTS|ActionBar|<select/);
  const anchor = panel("AnchorPanel");
  expect(anchor).toContain("{#each ANCHOR_POINTS as option}");
  expect(anchor.match(/runAnchor\(/g)).toHaveLength(1);
  expect(anchor).toContain("onclick={() => runAnchor(state, option)}");
  expect(anchor).toContain("disabled={state.busy || !active}");
  expect(anchor).toContain("aria-label={POINT_NAMES[option.id]}");
  expect(anchor).toContain("title={POINT_NAMES[option.id]}");
  expect(anchor).not.toMatch(/\$effect|onMount|evalTS|ActionBar|aria-pressed|onkey|onfocus|Move anchor/);
  for (const other of ["SequencePanel", "EasingsPanel", "ComposerActions"]) {
    expect(panel(other)).toContain("<ActionBar");
  }
  expect(readFileSync("src/js/main/ActionBar.svelte", "utf8")).toContain('onclick={apply}>{label}</button>');
});
