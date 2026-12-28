<!--
  H-Toolbelt — Expressions controls with explicit application.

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
  import ComposerActions from "./ComposerActions.svelte";
  import { evalTS } from "../../lib/utils/bolt";
  import { DYNAMICS_PRESETS, oscillation } from "../../../shared/dynamics";
  import { PENNER_PRESETS, penner } from "../../../shared/penner";
  import type { PennerDirection, PennerFamily } from "../../../shared/penner";

  let busy: boolean = $state(false);
  let between = $state(false);
  let family: PennerFamily = $state("back");
  let direction: PennerDirection = $state("out");
  const curve = $derived(PENNER_PRESETS.find(p => p.family === family && p.direction === direction)!);
  const points = $derived(Array.from({ length: 241 }, (_, i) =>
    (40 + i) + "," + (113 - 76 * penner(curve.id, i / 240))
  ).join(" "));

  let effect = $state("bounce");
  let strength = $state("Medium");
  const preset = $derived(DYNAMICS_PRESETS.find(p => p.id === effect + "-" + strength.toLowerCase())!);
  const path = $derived(Array.from({length: 151}, (_, i) =>
    "L" + (86 + i * 1.4) + " " + (53 + (effect === "bounce" ? 1 : -1) * 340 * oscillation(preset, i / 120))
  ).join(" "));
</script>

<div class="controls" aria-hidden={!active}>
  <div class="segments" role="group" aria-label="Timing">
    <button disabled={busy} aria-pressed={!between} onclick={() => { between = false; }}>After keyframes</button>
    <button disabled={busy} aria-pressed={between} onclick={() => { between = true; }}>Between keyframes</button>
  </div>
  {#if between}
    <div class="visual">
      {curve.label}
      <svg viewBox="0 0 310 154" aria-label="{curve.label} normalized value over normalized time" role="img">
        <path d="M40 37H280M40 113H280M40 37V113M280 37V113" stroke="currentColor"
          opacity=".45" stroke-dasharray="3 4" fill="none" />
        <g font-size="11" text-anchor="middle" fill="var(--htb-text)">
          <text x="30" y="41">1</text><text x="30" y="117">0</text>
          <text transform="translate(14 75) rotate(-90)">Normalized value</text>
          <text x="160" y="150">Normalized time · 0 to 1</text>
        </g>
        <polyline {points} stroke="currentColor" stroke-width="2" fill="none" />
      </svg>
      <small>{curve.hint}</small>
    </div>
    <label>Family
      <select disabled={busy} bind:value={family}>
        <option value="back">Back</option>
        <option value="elastic">Elastic</option>
        <option value="bounce">Bounce</option>
      </select>
    </label>
    <label>Direction
      <select disabled={busy} bind:value={direction}>
        <option value="in">In</option>
        <option value="out">Out</option>
        <option value="in-out">In-Out</option>
      </select>
    </label>
    <p>Applies between every adjacent keyframe.</p>
  {:else}
    <div class="visual">
      {preset.label}
      <svg viewBox="0 0 310 150" aria-label="Illustrative arrival" role="img">
        <path d="M12 53H298" stroke="currentColor" opacity=".4" stroke-dasharray="3 4" />
        <path d="M12 135L86 53 {path}" stroke="currentColor" stroke-width="2" fill="none"/>
      </svg>
      <small>Illustrative response · {preset.hint}</small>
    </div>
    <label>Effect
      <select disabled={busy} bind:value={effect}>
        <option value="bounce">Bounce</option><option value="elastic">Elastic</option>
      </select>
    </label>
    <div><small>Intensity</small>
      <div class="segments" role="group" aria-label="Intensity">
        {#each ["Soft", "Medium", "Hard"] as level}
          <button disabled={busy} aria-pressed={strength === level} onclick={() => { strength = level; }}>{level}</button>
        {/each}
      </div>
    </div>
  {/if}
</div>
<ComposerActions {active} bind:busy stage={between ? "Penner" : "Dynamics"}
  apply={() => between ? evalTS("applyPenner", curve.id)
    : evalTS("applyExpression", preset.kind, preset.amplitude, preset.frequency, preset.decay)} />
