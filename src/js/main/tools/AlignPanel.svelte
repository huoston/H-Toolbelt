<!--
  H-Toolbelt — Direct alignment and distribution.

  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  Email: hello@huoston.art
  Version: 0.2.0
  Created: 2026-07-29
  Modified: 2026-12-28
  License: GPL-3.0-or-later
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script lang="ts">
  let { active }: { active: boolean } = $props();
  import { runAlign } from "./alignAction";
  import type { AlignState } from "./alignAction";
  import {
    ALIGN_MODES,
    ALIGN_TARGETS,
    DEFAULT_ALIGN_TO,
    DISTRIBUTE_AXES,
  } from "../../../shared/align";
  import type { AlignMode } from "../../../shared/align";
  import Icon from "../icons/Icon.svelte";
  import type { IconName } from "../icons/icons";

  // Mode id -> glyph. The map lives here rather than in `shared/align` because
  // the host has no use for an icon name, and `shared` is compiled into the
  // ExtendScript bundle where SVG is meaningless.
  const ALIGN_ICONS: Record<AlignMode, IconName> = {
    left: "align-left",
    hcenter: "align-hcenter",
    right: "align-right",
    top: "align-top",
    vcenter: "align-vcenter",
    bottom: "align-bottom",
  };

  const labels = ["Left", "Center", "Right", "Top", "Middle", "Bottom"];
  const state: AlignState = $state({
    reference: DEFAULT_ALIGN_TO, busy: false, feedback: "", isError: false,
  });
</script>

<div class="controls" aria-hidden={!active}>
  <div>
    <small>Reference</small>
    <div class="segments" role="group" aria-label="Reference">
      {#each ALIGN_TARGETS as target}
        <button type="button" disabled={state.busy || !active} title={target.title}
          aria-pressed={state.reference === target.id}
          onclick={() => { state.reference = target.id; state.feedback = ""; }}>
          {target.label}
        </button>
      {/each}
    </div>
  </div>
  <div>
    <small>Align</small>
    <div class="matrix" role="group" aria-label="Align">
      {#each ALIGN_MODES as mode, i}
        <button type="button" disabled={state.busy || !active} title={mode.title}
          onclick={() => runAlign(state, mode.id)}>
          <Icon name={ALIGN_ICONS[mode.id]} />{labels[i]}
        </button>
      {/each}
    </div>
  </div>
  <div>
    <small>Distribute</small>
    <div class="matrix distribution" role="group" aria-label="Distribute">
      {#each DISTRIBUTE_AXES as axis}
        <button type="button" disabled={state.busy || !active} title={axis.title}
          onclick={() => runAlign(state, axis.id)}>
          <Icon name={axis.id === "x" ? "distribute-horizontal" : "distribute-vertical"} />{axis.label}
        </button>
      {/each}
    </div>
  </div>
  <p>Shape groups use path bounds; strokes and effects are excluded.</p>
</div>
<footer>
  <div role="status" aria-live="polite" class="htb-feedback" class:htb-error={state.isError && state.feedback}>
    {state.feedback || "Select layers or top-level groups in one shape layer."}
  </div>
</footer>

<style>
  .matrix { margin-top: 5px; }
  .matrix.distribution { grid-template-columns: repeat(2, minmax(0, 1fr)); }
</style>
