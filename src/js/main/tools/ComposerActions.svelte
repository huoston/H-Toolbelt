<!--
  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  Email: hello@huoston.art
  Version: 0.2.0
  Created: 2026-12-27
  Modified: 2026-12-28
  License: GPL-3.0-or-later
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script module lang="ts">
  let editing = $state(false);
</script>
<script lang="ts">
  import { untrack } from "svelte";
  import ActionBar from "../ActionBar.svelte";
  import { evalTS } from "../../lib/utils/bolt";
  import { toolResult } from "../toolResult";

  let { active, stage, apply, busy = $bindable(false) }: {
    active: boolean;
    stage: "Dynamics" | "Penner" | "Loop";
    apply: () => Promise<{ applied: number; message: string }>;
    busy: boolean;
  } = $props();

  let feedback = $state("");
  let isError = $state(false);
  let revision = 0;
  let history = "";
  let failed = false;
  const labels = { Dynamics: "Apply dynamics", Penner: "Apply Penner", Loop: "Apply loop" };

  function remove() {
    if (stage === "Penner") return evalTS("removePenner");
    if (stage === "Dynamics") return evalTS("removeDynamics");
    return evalTS("removeLoop");
  }

  function invalidate() {
    revision++;
    feedback = "";
    isError = false;
    history = "";
    failed = false;
  }

  async function refresh() {
    if (!active || editing) return;
    const request = ++revision;
    const previous = history;
    history = "";
    feedback = previous + "Reading selection…";
    isError = failed;
    failed = false;
    try {
      const current = await evalTS("inspectComposer");
      if (typeof current !== "string" || !current.trim()) throw new Error("Invalid inspection");
      if (request === revision) feedback = previous + "Selection · " + current;
    } catch {
      if (request === revision) {
        isError = true;
        feedback = previous + "Could not read selection. Refresh to check.";
      }
    }
  }

  $effect(() => {
    busy = editing;
    if (active && editing) feedback = "Waiting for After Effects…";
    if (active && !editing) untrack(() => { void refresh(); });
  });

  $effect(() => {
    if (active) {
      const read = () => { void refresh(); };
      window.addEventListener("focus", read);
      window.addEventListener("blur", invalidate);
      document.addEventListener("mouseenter", read);
      return () => {
        invalidate();
        window.removeEventListener("focus", read);
        window.removeEventListener("blur", invalidate);
        document.removeEventListener("mouseenter", read);
      };
    }
  });

  async function run(action: typeof apply) {
    if (!active || editing) return;
    const request = ++revision;
    editing = true;
    feedback = "Waiting for After Effects…";
    isError = false;
    let message = "";
    failed = false;
    try {
      const result = await toolResult(action(), text => {
        if (request === revision) feedback = text;
      });
      failed = result.applied === 0;
      message = result.message;
    } catch (error) {
      failed = true;
      message = String(error);
    } finally {
      editing = false;
    }
    if (request === revision || failed) history = "Last action · " + message + " · ";
  }
</script>

<ActionBar label={labels[stage]}
  apply={() => run(apply)}
  remove={{ label: "Remove " + stage, run: () => run(remove) }}
  clear={() => run(() => evalTS("clearExpressions"))}
  refresh={() => refresh()} {busy} {feedback} {isError} />
