<!--
  H-Toolbelt — workspace actions
  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script lang="ts">
  let { label, apply, clear, feedback, busy, isError, disabled = false }: {
    label: string;
    apply: () => void;
    clear?: () => void;
    feedback: string;
    busy: boolean;
    isError: boolean;
    disabled?: boolean;
  } = $props();
  const warning = $props.id();
</script>

<footer>
  {#if clear}
    <div class="htb-clear-note" id={warning}>Clear removes all expressions on selected properties, including hand-written ones.</div>
  {/if}
  <div class="actions">
    <div role="status" aria-live="polite" class="htb-feedback" class:htb-error={isError && feedback}>
      {feedback || (disabled ? "Review selection" : "Ready to apply")}
    </div>
    {#if clear}
      <button class="clear" disabled={busy} onclick={clear} aria-describedby={warning}>Clear expressions</button>
    {/if}
    <button class="primary" disabled={busy || disabled} onclick={apply}>{label} <span aria-hidden="true">↗</span></button>
  </div>
</footer>
