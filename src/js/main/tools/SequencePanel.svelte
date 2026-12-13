<!--
  H-Toolbelt — Layer Sequencing.

  Staggers the selected layers in time by an offset expressed in frames. The
  order is never the click order (After Effects does not preserve it); the user
  picks an explicit criterion instead, and Random exposes its seed so a cascade
  the user liked can be reproduced exactly.

  The host rewrites `startTime` only, so keyframes travel with their layer and
  nothing is trimmed.

  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  Email: hello@huoston.art
  Version: 0.1.0
  Created: 2026-07-20
  Modified: 2026-11-05
  License: GPL-3.0-or-later
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script lang="ts">
  let { active }: { active: boolean } = $props();
  import { evalTS } from "../../lib/utils/bolt";
  import { toolResult } from "../toolResult";
  import { SEQUENCE_ORDERS, resolveSequenceOrder } from "../../../shared/sequence";
  import ActionBar from "../ActionBar.svelte";
  import type { SequenceOrder } from "../../../shared/sequence";

  let order: SequenceOrder = $state("timeline");
  let offsetFrames: number = $state(2);
  let seed: number = $state(1);

  let feedback: string = $state("");
  let isError: boolean = $state(false);
  let busy: boolean = $state(false);

  const apply = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    isError = false;
    feedback = "Sequencing…";
    try {
      // The number inputs can hand back an empty string as NaN; fall back to a
      // sane value rather than sending garbage across the bridge.
      const frames = Number.isFinite(offsetFrames) ? offsetFrames : 0;
      const s = Number.isFinite(seed) ? Math.floor(seed) : 1;
      const res = await toolResult(evalTS("sequenceLayers", order, frames, s), (message) => (feedback = message));
      isError = res.applied === 0;
      feedback = isError ? "Not applied: " + res.message : res.message;
    } catch (e) {
      isError = true;
      feedback = "Error: " + (e instanceof Error ? e.message : String(e));
    } finally {
      busy = false;
    }
  };

  // Re-roll advances the seed rather than randomizing it, so the user can always
  // walk back one step to the arrangement they just saw.
  const reroll = (): void => {
    feedback = "";
    seed = (Number.isFinite(seed) ? Math.floor(seed) : 1) + 1;
  };
  const rows = $derived(resolveSequenceOrder([1,2,3,4].map(index => ({
    index, id: index, startTime: 0, inPoint: index,
  })), order, seed));
</script>

<div class="controls" aria-hidden={!active}>
  <div class="visual">
    Layer timing
    <svg viewBox="0 0 300 154" role="img" aria-label="Illustrative stagger">
      {#each rows as row, i}
        {@const x = 6 + (offsetFrames < 0 ? 3-i : i) * Math.min(Math.abs(offsetFrames || 0)*6, 42)}
        <rect {x} y={10+i*36} width="160" height="24" rx="3" fill="var(--htb-surface-hover)"/>
        <path d="M{x} {10+i*36}v24" stroke="currentColor" stroke-width="2"/>
        <text x={x+10} y={26+i*36} style="color:var(--htb-text)" fill="currentColor">Layer {row.index}</text>
      {/each}
    </svg>
    <small>Illustrative order · {offsetFrames || 0} frames apart</small>
  </div>
  <label>Order
    <select bind:value={order} disabled={busy} onchange={() => feedback = ""}>
      {#each SEQUENCE_ORDERS as spec}<option value={spec.id}>{spec.label}</option>{/each}
    </select>
  </label>
  <label>Offset · frames
    <input type="number" step="1" bind:value={offsetFrames} oninput={() => feedback = ""} disabled={busy}/>
  </label>
  {#if order === "random"}
    <div class="split">
      <label>Seed<input type="number" step="1" bind:value={seed} oninput={() => feedback = ""} disabled={busy}/></label>
      <button disabled={busy} onclick={reroll}>Next seed</button>
    </div>
  {/if}
</div>
<ActionBar label="Sequence layers" {apply} {busy} {feedback} {isError} />
