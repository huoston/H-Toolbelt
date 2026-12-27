<!--
  H-Toolbelt — main panel.

  A tab shell over six tools. This component owns the tab state and the layout;
  every tool lives in its own self-contained component under ./tools/ and is
  reached only through the panel it sits in.

  WHY EVERY PANEL STAYS MOUNTED: tab switching toggles CSS `display`, never
  `{#if}`. Two reasons, and neither is cosmetic. First, state: the curve editor's
  hand-tuned bezier and the sequencing order both live in component state, and
  an {#if} would quietly reset them every time the user looked at another tab. Second, mounting: this panel has already
  been broken twice by mount-time failures in CEP's CEF (P02a, P02b), and
  mounting each tool once on boot means those failures surface immediately and
  identically for everyone, instead of hiding behind a tab nobody clicked yet.

  Boot hardening: the UI renders from CSS custom properties that already carry
  fixed dark fallbacks (also set by boot-guard), so it mounts with or without the
  AE theme. Theming is applied lazily and defensively in onMount, once, at app
  level rather than per tool. Mount-time errors are surfaced by the window error
  handlers and the mount() try/catch in index-svelte.ts, routed to the plain-DOM
  renderer in boot-guard — no <svelte:boundary>, which masks mount-time errors in
  CEP's CEF.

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
  import { onMount } from "svelte";
  import Tabs from "./Tabs.svelte";
  import ToolSection from "./ToolSection.svelte";
  import { TOOLS } from "./registry";
  import { DEFAULT_TAB, TABS, tabButtonId, tabPanelId } from "./tabs";
  import type { TabId } from "./tabs";
  import About from "./About.svelte";
  import Icon from "./icons/Icon.svelte";
  import { initAeTheme } from "./theme";
  import "../index.scss";
  import "./main.scss";

  let activeTab: TabId = $state(DEFAULT_TAB);
  let selected = $state<Record<TabId, typeof TOOLS[number]["id"]>>({ motion: "easing", transform: "anchor" });
  let aboutOpen: boolean = $state(false);

  onMount(() => {
    // Theming is optional enrichment; failure must not blank the panel.
    try {
      initAeTheme();
    } catch (e) {
      console.error("initAeTheme failed", e);
    }
  });
</script>

<main class="htb">
  <header class="htb-head">
    <h1 class="htb-title"><span aria-hidden="true">h.</span> H-Toolbelt</h1>
    <button
      class="htb-help"
      type="button"
      title="About H-Toolbelt"
      aria-label="About H-Toolbelt"
      onclick={() => (aboutOpen = true)}
    >
      <Icon name="help" size={15} />
    </button>
  </header>

  <Tabs bind:active={activeTab} />

  {#each TABS as tab}
    {@const tools = TOOLS.filter(t => t.group === tab.id)}
    <div class="workspace" hidden={activeTab !== tab.id} role="tabpanel"
      id={tabPanelId(tab.id)} aria-labelledby={tabButtonId(tab.id)}>
      <nav aria-label="Tools">
        <small>WORKSPACE</small>
        {#each tools as t}
          <button aria-pressed={selected[tab.id] === t.id} onclick={() => selected[tab.id] = t.id}>
            <Icon name={t.icon} />{t.name}
          </button>
        {/each}
      </nav>
      <label class="compact">Tool
        <select bind:value={selected[tab.id]}>
          {#each tools as t}<option value={t.id}>{t.name}</option>{/each}
        </select>
      </label>
      {#each tools as t (t.id)}
        {@const active = activeTab === tab.id && selected[tab.id] === t.id}
        <div class="pane" hidden={!active} data-tool={t.id}>
          <ToolSection title={t.name} help={t.help}>
            <t.component {active} />
          </ToolSection>
        </div>
      {/each}
    </div>
  {/each}
  <About bind:open={aboutOpen} />
</main>
