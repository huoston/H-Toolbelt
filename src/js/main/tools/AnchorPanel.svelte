<!--
  H-Toolbelt — Direct anchor actions.

  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  Email: hello@huoston.art
  Version: 0.2.0
  Created: 2026-07-20
  Modified: 2026-12-28
  License: GPL-3.0-or-later
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script lang="ts">
  let { active }: { active: boolean } = $props();
  import { runAnchor } from "./anchorAction";
  import type { AnchorState } from "./anchorAction";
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

  const state: AnchorState = $state({
    point: ANCHOR_POINTS[4], busy: false, feedback: "", isError: false,
  });
</script>

<div class="controls" aria-hidden={!active}>
  <div class="visual">
    Illustrative preview · {POINT_NAMES[state.point.id]}
    <svg viewBox="0 0 300 170" role="img" aria-label="Example pivot in layer bounds">
      <g transform="rotate(-12 150 85)">
        <rect x="85" y="35" width="130" height="100" fill="currentColor" fill-opacity=".1" stroke="currentColor" />
        <circle cx={85 + 130 * state.point.fx} cy={35 + 100 * state.point.fy} r="6" fill="currentColor" stroke="var(--htb-surface)" stroke-width="2"/>
      </g>
    </svg>
    <small>Click a point to apply it immediately.</small>
  </div>
  <div class="matrix pivot" role="group" aria-label="Anchor position">
    {#each ANCHOR_POINTS as option}
      <button type="button" aria-label={POINT_NAMES[option.id]} title={POINT_NAMES[option.id]}
        disabled={state.busy || !active} onclick={() => runAnchor(state, option)}>{option.label}</button>
    {/each}
  </div>
</div>
<footer>
  <div role="status" aria-live="polite" class="htb-feedback" class:htb-error={state.isError}>
    {state.feedback || "Select whole layers or a supported shape group."}
  </div>
</footer>
