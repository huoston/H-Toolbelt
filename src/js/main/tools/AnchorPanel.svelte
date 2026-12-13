<!--
  H-Toolbelt — Anchor controls with explicit application.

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
  import ActionBar from "../ActionBar.svelte";
  import { evalTS } from "../../lib/utils/bolt";
  import { toolResult } from "../toolResult";
  import { ANCHOR_POINTS } from "../../../shared/anchor";

  // Point id -> readable name. Lives here rather than in `shared/anchor` because
  // the host has no use for it, and `shared` is compiled into the host bundle.
  const POINT_NAMES: Record<string, string> = {
    "top-left": "Top left",
    "top-center": "Top center",
    "top-right": "Top right",
    "middle-left": "Middle left",
    center: "Center",
    "middle-right": "Middle right",
    "bottom-left": "Bottom left",
    "bottom-center": "Bottom center",
    "bottom-right": "Bottom right",
  };

  let feedback: string = $state("");
  let isError: boolean = $state(false);
  let busy: boolean = $state(false);

  const setAnchor = async (pointId: string): Promise<void> => {
    if (busy) return;
    busy = true;
    isError = false;
    feedback = "Applying…";
    try {
      const res = await toolResult(evalTS("setAnchorPoint", pointId), (message) => (feedback = message));
      isError = res.applied === 0;
      feedback = isError ? "Not applied: " + res.message : res.message;
    } catch (e) {
      isError = true;
      feedback = `Error: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      busy = false;
    }
  };

  let point = $state(ANCHOR_POINTS[4]);
</script>

<div class="controls" aria-hidden={!active}>
  <div class="visual">
    {POINT_NAMES[point.id]}
    <svg viewBox="0 0 300 170" role="img" aria-label="Pivot in layer bounds">
      <g transform="rotate(-12 150 85)">
        <rect x="85" y="35" width="130" height="100" fill="currentColor" fill-opacity=".1" stroke="currentColor" />
        <circle cx={85 + 130 * point.fx} cy={35 + 100 * point.fy} r="6" fill="currentColor" stroke="var(--htb-surface)" stroke-width="2"/>
      </g>
    </svg>
    <small>Layer bounds · Position is compensated</small>
  </div>
  <div class="matrix pivot" role="group" aria-label="Anchor position">
    {#each ANCHOR_POINTS as option}
      <button aria-label={POINT_NAMES[option.id]} title={POINT_NAMES[option.id]} disabled={busy}
        aria-pressed={point.id === option.id} onclick={() => { point = option; feedback = ""; }}>{option.label}</button>
    {/each}
  </div>
</div>
<ActionBar label="Move anchor" apply={() => setAnchor(point.id)} {busy} {feedback} {isError} />
