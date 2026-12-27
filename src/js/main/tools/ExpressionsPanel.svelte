<!--
  H-Toolbelt — Expressions controls with explicit application.

  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  Email: hello@huoston.art
  Version: 0.1.0
  Created: 2026-07-20
  Modified: 2026-12-27
  License: GPL-3.0-or-later
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script lang="ts">
  let { active }: { active: boolean } = $props();
  import ComposerActions from "./ComposerActions.svelte";
  import { evalTS } from "../../lib/utils/bolt";
  import { DYNAMICS_PRESETS } from "../../../shared/dynamics";
  import { oscillation } from "../../../shared/dynamics";

  let busy: boolean = $state(false);

  let effect = $state("bounce");
  let strength = $state("Medium");
  const preset = $derived(DYNAMICS_PRESETS.find(p => p.id === effect + "-" + strength.toLowerCase())!);
  const path = $derived(Array.from({length: 151}, (_, i) =>
    "L" + (86 + i * 1.4) + " " + (53 + (effect === "bounce" ? 1 : -1) * 340 * oscillation(preset, i / 120))
  ).join(" "));
</script>

<div class="controls" aria-hidden={!active}>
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
</div>
<ComposerActions {active} bind:busy stage="Dynamics"
  apply={() => evalTS("applyExpression", preset.kind, preset.amplitude, preset.frequency, preset.decay)} />
