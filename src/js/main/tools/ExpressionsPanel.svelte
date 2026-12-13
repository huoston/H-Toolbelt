<!--
  H-Toolbelt — Expressions controls with explicit application.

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
  import { DYNAMICS_PRESETS } from "../../../shared/dynamics";
  import type { DynamicsPreset } from "../../../shared/dynamics";
  import { oscillation } from "../../../shared/dynamics";

  let feedback: string = $state("");
  let isError: boolean = $state(false);
  let busy: boolean = $state(false);

  const apply = async (p: DynamicsPreset): Promise<void> => {
    if (busy) return;
    busy = true;
    isError = false;
    feedback = "Applying…";
    try {
      const res = await toolResult(
        evalTS("applyExpression", p.kind, p.amplitude, p.frequency, p.decay),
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
    <select disabled={busy} bind:value={effect} onchange={() => feedback = ""}>
      <option value="bounce">Bounce</option><option value="elastic">Elastic</option>
    </select>
  </label>
  <div><small>Intensity</small>
    <div class="segments" role="group" aria-label="Intensity">
      {#each ["Soft", "Medium", "Hard"] as level}
        <button disabled={busy} aria-pressed={strength === level} onclick={() => { strength = level; feedback = ""; }}>{level}</button>
      {/each}
    </div>
  </div>
</div>
<ActionBar label="Apply dynamics" apply={() => apply(preset)} {clear} {busy} {feedback} {isError} />
