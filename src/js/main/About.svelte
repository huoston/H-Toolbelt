<!--
  H-Toolbelt — Help / About overlay.

  Author credit, version, links and licence. Rendered in-panel rather than in a
  new window: a CEP extension has one webview, and a popup would be a second
  thing to manage for content this small.

  LINKS GO THROUGH `openLinkInBrowser`, the project's existing helper, which uses
  `csi.openURLInDefaultBrowser` when CEP is present and falls back to navigation
  otherwise. Not `window.open`: inside the panel that either does nothing or
  replaces the panel itself with the page, which would look like a crash.

  The version is imported from package.json — the same file `cep.config.ts` reads
  when it stamps the manifest — so the number shown here cannot drift from the
  number in the installed extension.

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
  import { openLinkInBrowser } from "../lib/utils/bolt";
  import { version } from "../../../package.json";
  import Icon from "./icons/Icon.svelte";

  let { open = $bindable() }: { open: boolean } = $props();

  const SITE_URL = "https://huoston.art/";
  const REPO_URL = "https://github.com/huoston/H-Toolbelt";

  const close = (): void => {
    open = false;
  };

  const openUrl = (url: string): void => {
    try {
      openLinkInBrowser(url);
    } catch (e) {
      // A link that will not open must not take the panel down with it.
      console.error("Could not open", url, e);
    }
  };

  // Native modal isolation is available in Chromium 88. Explicit wrapping
  // keeps Tab inside the panel even at the embedded browser's boundaries.
  const focusOnOpen = (node: HTMLDialogElement) => {
    const opener = document.querySelector<HTMLElement>(".htb-help");
    const controls = node.querySelectorAll("button");
    const first = controls[0];
    const last = controls[controls.length - 1];
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if (event.key === "Tab") {
        const edge = event.shiftKey ? first : last;
        if (document.activeElement === edge || !node.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
    };
    node.showModal();
    first.focus();
    document.addEventListener("keydown", keydown, true);
    return {
      destroy() {
        document.removeEventListener("keydown", keydown, true);
        node.close();
        const fallback = document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
        (opener?.isConnected ? opener : fallback)?.focus();
      },
    };
  };
</script>

{#if open}
  <dialog
    class="htb-about"
    aria-label="About H-Toolbelt"
    oncancel={(event) => { event.preventDefault(); close(); }}
    use:focusOnOpen
  >
    <div class="htb-about-card">
      <div class="htb-about-head">
        <h2 class="htb-about-title">H-Toolbelt</h2>
        <button
          class="htb-about-close"
          type="button"
          title="Close (Esc)"
          aria-label="Close"
          onclick={close}
        >
          <Icon name="close" size={14} />
        </button>
      </div>

      <p class="htb-about-version">Version {version}</p>

      <p class="htb-about-by">by Dr. Huoston Rodrigues</p>

      <div class="htb-about-links">
        <button
          class="htb-about-link"
          type="button"
          title="Open huoston.art in your browser"
          onclick={() => openUrl(SITE_URL)}
        >
          huoston.art
        </button>
        <button
          class="htb-about-link"
          type="button"
          title="Open the project on GitHub"
          onclick={() => openUrl(REPO_URL)}
        >
          GitHub
        </button>
      </div>

      <p class="htb-about-licence">
        Free and open source under GPL-3.0-or-later.
      </p>
    </div>
  </dialog>
{/if}

<style lang="scss">
  .htb-about {
    width: 260px;
    max-width: calc(100% - 32px);
    max-height: calc(100% - 32px);
    margin: auto;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
  }

  .htb-about::backdrop {
    background: rgba(0, 0, 0, 0.55);
  }

  .htb-about-card {
    box-sizing: border-box;
    width: 100%;
    max-width: 260px;
    padding: 14px;
    color: var(--htb-text, #e0e0e0);
    background-color: var(--htb-bg, #1e1e1e);
    border: 1px solid var(--htb-border, #3a3a3a);
    border-radius: 6px;
  }

  .htb-about-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .htb-about-head > * + * {
    margin-left: 8px;
  }

  .htb-about-title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  .htb-about-close {
    appearance: none;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4px;
    color: var(--htb-text-muted, #9a9a9a);
    background: transparent;
    border: 1px solid transparent;
    border-radius: 3px;
    cursor: pointer;
  }

  .htb-about-close:hover {
    color: var(--htb-text, #e0e0e0);
    border-color: var(--htb-border, #3a3a3a);
  }

  .htb-about-version,
  .htb-about-by,
  .htb-about-licence {
    margin: 8px 0 0;
    font-size: 11px;
    color: var(--htb-text-muted, #9a9a9a);
  }

  .htb-about-by {
    color: var(--htb-text, #e0e0e0);
    font-weight: 600;
  }

  // Wrapping row: half the gutter on each item, cancelled on the container. The
  // top margin is the 12px above the row minus that half.
  .htb-about-links {
    display: flex;
    flex-wrap: wrap;
    margin: 9px -3px -3px;
  }

  // Buttons, not anchors: these do not navigate the panel, they hand a URL to
  // the OS browser. An <a href> here would risk replacing the panel's own page.
  .htb-about-link {
    appearance: none;
    flex: 1 1 auto;
    margin: 3px;
    padding: 6px 10px;
    font-size: 11px;
    font-weight: 500;
    font-family: inherit;
    color: var(--htb-text, #e0e0e0);
    background-color: var(--htb-surface, #2a2a2a);
    border: 1px solid var(--htb-border, #3a3a3a);
    border-radius: 4px;
    cursor: pointer;
  }

  .htb-about-link:hover {
    background-color: var(--htb-surface-hover, #333333);
    border-color: var(--htb-accent, #2f6fb0);
  }

  .htb-about-licence {
    margin-top: 12px;
    line-height: 1.4;
  }
</style>
