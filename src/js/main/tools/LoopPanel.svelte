<!--
  H-Toolbelt — Loop controls with explicit application.

  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  Email: hello@huoston.art
  Version: 0.2.0
  Created: 2026-07-28
  Modified: 2026-11-05
  License: GPL-3.0-or-later
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script lang="ts">
  let { active }: { active: boolean } = $props();
  import ActionBar from "../ActionBar.svelte";
  import { evalTS } from "../../lib/utils/bolt";
  import { toolResult } from "../toolResult";
  import {
    DEFAULT_LOOP_DIR,
    DEFAULT_LOOP_KEYFRAMES,
    DEFAULT_LOOP_TYPE,
    LOOP_DIRECTIONS,
    LOOP_TYPES,
    usesKeyframeCount,
  } from "../../../shared/loop";
  import type { LoopDir, LoopType } from "../../../shared/loop";

  let loopType: LoopType = $state(DEFAULT_LOOP_TYPE);
  let direction: LoopDir = $state(DEFAULT_LOOP_DIR);
  let keyframes: number = $state(DEFAULT_LOOP_KEYFRAMES);

  let feedback: string = $state("");
  let isError: boolean = $state(false);
  let busy: boolean = $state(false);

  // Continue extrapolates rather than replaying a segment, so the count has
  // nothing to act on. Mirrors what the generator does with the argument.
  const countApplies = $derived(usesKeyframeCount(loopType));

  /** Guard the bridge against an empty numeric input arriving as NaN. */
  const num = (v: number): number =>
    Number.isFinite(v) ? v : DEFAULT_LOOP_KEYFRAMES;

  const apply = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    isError = false;
    feedback = "Applying…";
    try {
      const res = await toolResult(
        countApplies ? evalTS("applyLoop", loopType, direction, num(keyframes)) : evalTS("applyLoop", loopType, direction),
        (message) => (feedback = message)
      );
      isError = res.applied === 0;
      feedback = isError ? "Not applied: " + res.message : res.message;
    } catch (e) {
      isError = true;
      feedback = `Error: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      busy = false;
    }
  };

  const clear = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    isError = false;
    feedback = "Clearing…";
    try {
      const res = await toolResult(evalTS("clearExpressions"), (message) => (feedback = message));
      isError = res.applied === 0;
      feedback = isError ? "Not cleared: " + res.message : res.message;
    } catch (e) {
      isError = true;
      feedback = `Error: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      busy = false;
    }
  };

  const traces: Record<LoopType, string> = {
    cycle: "M10 124L105 24V124L200 24V124L295 24",
    pingpong: "M10 124L105 24L200 124L295 24",
    offset: "M10 130Q100 130 105 92Q195 92 200 54Q290 54 295 16",
    continue: "M10 130Q50 130 105 105L295 19",
  };
</script>

<div class="controls" aria-hidden={!active}>
  <div class="visual">
    {LOOP_TYPES.find(t => t.id === loopType)?.label} · {direction}
    <svg viewBox="0 0 305 150" aria-label="Illustrative loop" role="img">
      <path d={traces[loopType]} transform={direction === "in" ? "translate(305 0) scale(-1 1)" : ""}
        fill="none" stroke="currentColor" stroke-width="2"/>
    </svg>
    <small>{direction === "out" ? "After the last key" : "Before the first key"} · Illustration</small>
  </div>
  <label>Behavior
    <select bind:value={loopType} disabled={busy} onchange={() => feedback = ""}>
      {#each LOOP_TYPES as t}<option value={t.id}>{t.label}</option>{/each}
    </select>
  </label>
  <div><small>Direction</small>
    <div class="segments" role="group" aria-label="Direction">
      {#each LOOP_DIRECTIONS as d}
        <button disabled={busy} aria-pressed={direction === d.id} onclick={() => { direction = d.id; feedback = ""; }}>{d.label}</button>
      {/each}
    </div>
  </div>
  <label>Keyframes · {countApplies ? "0 uses all" : "unused for Continue"}
    <input type="number" min="0" step="1" bind:value={keyframes} oninput={() => feedback = ""} disabled={busy || !countApplies} />
  </label>
</div>
<ActionBar label="Apply loop" {apply} {clear} {busy} {feedback} {isError} />
