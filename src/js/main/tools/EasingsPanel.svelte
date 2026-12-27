<!--
  H-Toolbelt — Easings.

  Cubic-bezier preset buttons load a curve into the draggable CurveEditor; Apply
  sends the editor's current curve (preset or hand-tuned) to the native temporal
  ease engine via a typed evalTS call.

  Feedback stays beside Apply and belongs to the submitted curve.

  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  Email: hello@huoston.art
  Version: 0.2.0
  Created: 2026-07-09
  Modified: 2026-11-05
  License: GPL-3.0-or-later
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script lang="ts">
  import { buildInfo, evalTS } from "../../lib/utils/bolt";
  import { toolResult } from "../toolResult";
  import { EASING_PRESETS } from "../../../shared/easing";
  import type { Bezier } from "../../../shared/easing";
  import { planEasing } from "../../../shared/easing-plan";
  import type { Inspection, Mode } from "../../../shared/easing-plan";
  import { untrack } from "svelte";
  import CurveEditor from "../CurveEditor.svelte";
  import ActionBar from "../ActionBar.svelte";

  let { active }: { active: boolean } = $props();
  const families = [...new Set(EASING_PRESETS.map(p => p.label.replace(/ (In-Out|In|Out)$/, "")))];
  let family = $state("Easy Ease");
  let direction = $state("In-Out");
  const directional = $derived(family !== "Linear" && family !== "Easy Ease");
  function choose(name: string, side: string) {
    const label = name === "Linear" || name === "Easy Ease" ? name : name + " " + side;
    const chosen = EASING_PRESETS.find(p => p.label === label)!;
    family = name;
    direction = side;
    bezier = [...chosen.bezier];
    feedback = "";
  }
  let bezier: Bezier = $state([...EASING_PRESETS.find(p => p.id === "easy-ease")!.bezier]);
  let sequence = $state(false);
  let mode: Mode = $state("each");
  let scope = $state.raw<Inspection | null>(null);
  let reading = $state(false);
  let notice = $state("");
  let identity = $state("");
  let feedback = $state("");
  let busy = $state(false);
  let isError = $state(false);
  let submitted = $state.raw<Bezier | null>(null);
  let generation = 0;
  let controls: HTMLDivElement;
  const targets = $derived(scope?.targets ?? []);
  const plan = $derived(planEasing(targets, bezier, mode));
  const pass = $derived(planEasing(targets, bezier, "pass"));
  const disabledReason = $derived.by(() => {
    if (reading) return "Checking the current selection…";
    if (plan.segments) return "";
    if (notice) return notice;
    const refusal = targets.find(t => t.readFailed) ?? targets.find(t => t.refusal);
    if (refusal) return refusal.refusal;
    if (plan.keys < 2) return "Select at least two consecutive keyframes.";
    if (mode === "pass" && plan.keys < 3) return "Pass through needs three consecutive keys. Choose Each segment for two.";
    return plan.skipped.join(" / ") || "Select consecutive keyframes on one property.";
  });
  const title = $derived(EASING_PRESETS.find(p => p.bezier.every((n,i) => n === bezier[i]))?.label ?? "Custom curve");

  // Draw cumulative absolute change with the exact planned time handles.
  const trace = $derived.by(() => {
    if (plan.runs.length !== 1) return null;
    const segments = plan.runs[0].segments;
    const start = segments[0].start.time;
    const duration = segments[segments.length - 1].end.time - start;
    const total = segments.reduce((a,s) => a + Math.abs(s.delta), 0);
    if (!total || !Number.isFinite(total)) return null;
    const x = (t: number) => 10 + 280 * (t - start) / duration;
    const y = (v: number) => 138 - 124 * v / total;
    let sum = 0;
    let path = "M10 138";
    const dots = [{ x: 10, y: 138 }];
    for (const s of segments) {
      const dt = s.end.time - s.start.time;
      const h = dt * s.ease.out.influence / 100;
      const k = dt * s.ease.in.influence / 100;
      const end = sum + Math.abs(s.delta);
      const v1 = sum + h * Math.abs(s.ease.out.speed);
      const v2 = end - k * Math.abs(s.ease.in.speed);
      if (v1 > end + 1e-8 || v2 < sum - 1e-8) return null;
      path += " C" + x(s.start.time + h) + " " + y(v1) + " " + x(s.end.time - k) +
        " " + y(v2) + " " + x(s.end.time) + " " + y(end);
      dots.push({ x: x(s.end.time), y: y(end) });
      sum = end;
    }
    return { path, dots, duration };
  });

  async function refresh(keep = false) {
    if (!active || busy) return;
    const id = ++generation;
    if (!keep) feedback = "";
    reading = true;
    notice = "Reading selection…";
    const timer = setTimeout(() => {
      if (generation === id) {
        generation++;
        reading = false;
        scope = null;
        notice = "Selection unavailable. Refresh to try again.";
      }
    }, 5000);
    try {
      const data = await evalTS("inspectEasing");
      if (id !== generation) return;
      if (!Number.isInteger(data?.ticket) || !Array.isArray(data.targets) ||
          data.targets.some(t => !t || !Array.isArray(t.keys) || !Number.isInteger(t.count) ||
            typeof t.label !== "string" || typeof t.refusal !== "string" ||
            t.keys.some(k => !k || !Number.isFinite(k.time) || !Number.isInteger(k.index)))) {
        throw new Error("Invalid selection response");
      }
      if (scope && JSON.stringify(scope.targets) !== JSON.stringify(data.targets)) feedback = "";
      scope = data;
      notice = data.targets.length ? "" : "Select consecutive keyframes in a composition.";
    } catch (error) {
      if (id !== generation) return;
      scope = null;
      const reason = (error as { message?: string })?.message;
      notice = "Cannot inspect selection. " + (reason || "Refresh to try again.");
    } finally {
      clearTimeout(timer);
      if (id === generation) {
        identity = buildInfo();
        reading = false;
      }
    }
  }

  $effect(() => {
    if (active) untrack(() => void refresh(true));
  });

  async function apply() {
    if (!scope || !plan.segments || busy || reading) return;
    submitted = bezier;
    busy = true;
    isError = false;
    feedback = "Applying…";
    try {
      const result = await toolResult(evalTS("applyEasing", bezier, mode, scope.ticket), m => feedback = m);
      isError = !result.applied;
      feedback = (isError ? "Not applied: " : "") + result.message;
    } catch (e) {
      isError = true;
      feedback = e instanceof Error ? e.message : "Unknown outcome. Check the project.";
    } finally {
      busy = false;
      scope = null;
      void refresh(true);
    }
  }
</script>

<svelte:window onfocus={() => { if (!reading) void refresh(true); }} />
<div class="controls" bind:this={controls}>
  <div class="split">
    <strong>{targets.length === 1 ? targets[0].label : targets.length ? targets.length + " properties" : "Selection"}</strong>
    <button disabled={busy || reading} onclick={() => refresh()}>Refresh</button>
  </div>
  <div aria-live="polite">
    {notice || plan.keys + (plan.keys === 1 ? " keyframe" : " keyframes") + " · " + plan.segments +
      (plan.segments === 1 ? " eligible segment" : " eligible segments") + " · " + plan.groups + (plan.groups === 1 ? " group" : " groups")}
    {#if plan.skipped.length === 1}
      <p>Skipped · {plan.skipped[0]}</p>
    {:else if plan.skipped.length}
      <details><summary>{plan.skipped.length} skipped · Review reasons</summary>
        {#each plan.skipped as reason}<p>{reason}</p>{/each}
      </details>
    {/if}
    {#if plan.runs.length && (targets.length > 1 || plan.groups > 1)}
      <details><summary>Review targets</summary>
        {#each plan.runs as run}
          <p>{targets[run.target].label} · K{run.segments[0].start.index}–K{run.segments[run.segments.length - 1].end.index}</p>
        {/each}
      </details>
    {/if}
    {#if identity}
      <details>
        <summary>Selection diagnostics</summary>
        <pre class="selection-details">{identity + "\n" + (scope?.diagnostics?.join("\n\n") ?? notice)}</pre>
      </details>
    {/if}
  </div>
  <div class="segments" role="group" aria-label="Between keyframes">
    <button disabled={busy} aria-pressed={mode === "each"} onclick={() => { mode = "each"; feedback = ""; }}>Each segment</button>
    <button disabled={busy || !pass.segments} aria-pressed={mode === "pass"} onclick={() => { mode = "pass"; feedback = ""; }}>Pass through</button>
  </div>
  <p>{!pass.segments ? "Pass through requires 3 consecutive supported keys." :
    mode === "pass" ? "Internal curves adapt for continuous velocity. Stops at corners, pauses or reversals: " + plan.stops :
    "Repeat the curve on every eligible pair."}</p>
  <div class="visual">
    <div class="split"><strong>{title}</strong><small>{sequence ? "PLAN" : "NORMALIZED"}</small></div>
    <div class="split">
      <button aria-pressed={!sequence} onclick={() => sequence = false}>Curve</button>
      <button aria-pressed={sequence} onclick={() => sequence = true}>Sequence</button>
    </div>
    <div hidden={sequence}><CurveEditor bind:bezier /></div>
    {#if sequence}
      {#if trace}
        <svg viewBox="0 0 300 150" aria-label="Normalized cumulative change over time" role="img">
          <path d={trace.path} stroke="currentColor" fill="none" stroke-width="2"/>
          {#each trace.dots as dot}
            <path d="M{dot.x} 14V138" stroke="currentColor" stroke-dasharray="3 4" opacity=".5"/>
            <circle cx={dot.x} cy={dot.y} r="3" fill="currentColor"/>
          {/each}
        </svg>
        <small>Normalized cumulative change · 0–{trace.duration.toFixed(3)} s · Planned, before AE adjustments</small>
      {:else}
        <p>Preview unavailable. Use one eligible moving group with representable controls.</p>
      {/if}
    {/if}
  </div>
  <label>Curve family
    <select value={family} disabled={busy} onchange={e => choose(e.currentTarget.value, direction)}>
      {#each families as name}<option value={name}>{name}</option>{/each}
    </select>
  </label>
  {#if directional}
    <div><small>Direction</small>
      <div class="segments" role="group" aria-label="Easing direction">
        {#each ["In", "Out", "In-Out"] as d}
          <button aria-pressed={direction === d} disabled={busy} onclick={() => choose(family, d)}>{d}</button>
        {/each}
      </div>
    </div>
  {/if}
  <button onclick={() => {
    sequence = false;
    requestAnimationFrame(() => controls.querySelector<SVGElement>(".htb-curve-handle")?.focus());
  }}>↑ Back to editor</button>
</div>
<ActionBar label="Apply easing" {apply} {busy} {isError} disabled={reading || !plan.segments}
  feedback={isError && feedback ? (submitted !== bezier ? "Previous curve: " : "") + feedback :
    busy && submitted !== bezier ? "Previous curve: " + feedback :
    disabledReason || (submitted === bezier ? feedback : "")} />
