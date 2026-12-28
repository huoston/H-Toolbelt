<!--
  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script lang="ts">
  import ActionBar from "../ActionBar.svelte";
  import { runTiming } from "./timingAction";
  import type { TimingOperation } from "../../../shared/timing";

  let { active }: { active: boolean } = $props();
  const operations = {
    fps: ["Frame-Rate Match", "Apply frame rate", "Select whole layers. Posterize Time samples the image at this rate. Composition FPS stays the same."],
    snap: ["Snap-to-Frame", "Snap selected keys", "Select individual keys. Each moves to the nearest composition frame. Ties go forward."],
    reverse: ["Time Reverse", "Reverse selected keys", "Select consecutive keys to reverse their motion between the first and last key."],
    retime: ["Retime %", "Retime selected keys", "Select consecutive keys. The first stays fixed. 200% doubles the duration and 50% halves it."],
    hold: ["Hold Frames", "Hold selected keys", "Select individual keys. Each value holds until the next key."],
  };
  let op = $state<TimingOperation>("fps");
  let fps = $state(12);
  let percent = $state(100);
  let edit = $state({ busy: false, feedback: "", isError: false });
  const amount = $derived(op === "fps" ? fps : op === "retime" ? percent : 1);
  const invalid = $derived(!Number.isFinite(amount) || amount <= 0);
  const hint = $props.id();
  function clearFeedback() {
    edit.feedback = "";
    edit.isError = false;
  }
  function apply() {
    if (active && !invalid) void runTiming(edit, op, amount);
  }
</script>

<div class="controls" aria-hidden={!active}>
  <label>Operation
    <select bind:value={op} disabled={edit.busy} onchange={clearFeedback} aria-describedby={hint}>
      {#each Object.entries(operations) as [id, spec]}
        <option value={id}>{spec[0]}</option>
      {/each}
    </select>
  </label>
  <p id={hint}>{operations[op][2]}</p>
  {#if op === "fps"}
    <label>Frame rate · fps
      <input type="number" step="any" bind:value={fps} disabled={edit.busy} oninput={clearFeedback} aria-invalid={invalid}/>
    </label>
  {:else if op === "retime"}
    <label>Duration · %
      <input type="number" step="any" bind:value={percent} disabled={edit.busy} oninput={clearFeedback} aria-invalid={invalid}/>
    </label>
  {/if}
  {#if op !== "fps"}
    <p>Properties with expressions are skipped, even when disabled.</p>
  {/if}
</div>
<ActionBar label={operations[op][1]} {apply} busy={edit.busy} disabled={invalid}
  feedback={invalid ? "Enter a number greater than zero." : edit.feedback}
  isError={invalid || edit.isError} />
