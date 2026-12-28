<!--
  H-Toolbelt — workspace actions
  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  SPDX-License-Identifier: GPL-3.0-or-later
-->
<script lang="ts">
  let { label, apply, clear, remove, refresh, feedback, busy, isError, disabled = false }: {
    label: string;
    apply: () => void;
    clear?: () => void;
    remove?: { label: string; run: () => void };
    refresh?: () => void;
    feedback: string;
    busy: boolean;
    isError: boolean;
    disabled?: boolean;
  } = $props();
  const warning = $props.id();
</script>

<footer>
  {#if clear}
    <div class="htb-clear-note">
      <button class="clear" disabled={busy} onclick={clear} aria-describedby={warning}>Clear all expressions</button>
      <span id={warning}> Includes hand-written expressions on selected properties.</span>
    </div>
  {/if}
  <div class="actions">
    <div role="status" aria-live="polite" class="htb-feedback" class:htb-error={isError && feedback}>
      {feedback || (disabled ? "Review selection" : "Ready to apply")}
    </div>
    {#if refresh}
      <button disabled={busy} onclick={refresh}>Refresh</button>
    {/if}
    {#if remove}
      <button disabled={busy} onclick={remove.run}>{remove.label}</button>
    {/if}
    <button class="primary" disabled={busy || disabled} onclick={apply}>{label}</button>
  </div>
</footer>
