<!--
  H-Toolbelt — Align controls with explicit application.

  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  Email: hello@huoston.art
  Version: 0.2.0
  Created: 2026-07-29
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
    ALIGN_MODES,
    ALIGN_TARGETS,
    DEFAULT_ALIGN_TO,
    DISTRIBUTE_AXES,
  } from "../../../shared/align";
  import type { AlignMode, AlignTo, DistributeAxis } from "../../../shared/align";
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


  let alignTo: AlignTo = $state(DEFAULT_ALIGN_TO);

  let feedback: string = $state("");
  let isError: boolean = $state(false);
  let busy: boolean = $state(false);

  const align = async (mode: AlignMode): Promise<void> => {
    if (busy) return;
    busy = true;
    isError = false;
    feedback = "Aligning…";
    try {
      const res = await toolResult(evalTS("alignLayers", mode, alignTo), (message) => (feedback = message));
      isError = res.applied === 0;
      feedback = isError ? "Not applied: " + res.message : res.message;
    } catch (e) {
      isError = true;
      feedback = `Error: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      busy = false;
    }
  };

  const distribute = async (axis: DistributeAxis): Promise<void> => {
    if (busy) return;
    busy = true;
    isError = false;
    feedback = "Distributing…";
    try {
      const res = await toolResult(evalTS("distributeLayers", axis, alignTo), (message) => (feedback = message));
      isError = res.applied === 0;
      feedback = isError ? "Not applied: " + res.message : res.message;
    } catch (e) {
      isError = true;
      feedback = `Error: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      busy = false;
    }
  };

  let mode: AlignMode = $state("hcenter");
  let operation: "align" | DistributeAxis = $state("align");
  const labels = ["Left", "Center", "Right", "Top", "Middle", "Bottom"];
</script>

<div class="controls" aria-hidden={!active}>
  <div class="visual">
    {operation === "align" ? ALIGN_MODES.find(m => m.id === mode)?.title : "Distribute centers"} · {alignTo}
    <svg viewBox="0 0 300 154" aria-label="Illustrative arrangement" role="img">
      {#each [48, 92, 64] as size, i}
        {@const horizontal = operation === "x" || (operation === "align" && ["top","bottom","vcenter"].includes(mode))}
        {@const edge = operation !== "align" ? 77 - size/2 : mode === "left" || mode === "top" ? 14 :
          mode === "right" || mode === "bottom" ? 140-size : 77-size/2}
        <rect x={horizontal ? 36 + i*95 : edge+73} y={horizontal ? edge : 12 + i*50}
          width={horizontal ? 38 : size} height={horizontal ? size : 30}
          fill="currentColor" fill-opacity=".12" stroke="currentColor"/>
      {/each}
    </svg>
    <small>Illustrative layout</small>
  </div>
  <label>Operation
    <select disabled={busy} bind:value={operation} onchange={() => feedback = ""}>
      <option value="align">Align</option>
      {#each DISTRIBUTE_AXES as axis}<option value={axis.id}>Distribute {axis.label.toLowerCase()}ly</option>{/each}
    </select>
  </label>
  <div><small>{operation === "align" ? "Align to" : "Distribute within"}</small>
    <div class="segments">
      {#each ALIGN_TARGETS as target}
        <button disabled={busy} aria-pressed={alignTo === target.id} onclick={() => { alignTo = target.id; feedback = ""; }}>{target.label}</button>
      {/each}
    </div>
  </div>
  {#if operation === "align"}
    <div class="matrix">
      {#each ALIGN_MODES as m, i}
        <button disabled={busy} title={m.title} aria-pressed={mode === m.id} onclick={() => { mode = m.id; feedback = ""; }}>
          <Icon name={ALIGN_ICONS[m.id]} />{labels[i]}
        </button>
      {/each}
    </div>
  {/if}
</div>
<ActionBar label={operation === "align" ? "Align layers" : "Distribute layers"}
  apply={() => operation === "align" ? align(mode) : distribute(operation)} {busy} {feedback} {isError} />
