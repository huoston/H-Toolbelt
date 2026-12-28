# H-Toolbelt documentation

Usage guides for each tool in the panel. Every guide lists the messages the tool
can show you and what they mean — the panel refuses work it cannot do safely, and
the message tells you why.

| Guide                              | What it covers                                                           |
| ---------------------------------- | ------------------------------------------------------------------------ |
| [Easings](./easings.md)            | Cubic-bezier keyframe easing from presets or the draggable curve editor. |
| [Dynamics](./expressions.md)       | Add a velocity-driven response after keys. |
| [Penner](./penner.md)              | Preview and apply Back, Elastic or Bounce between keys. |
| [Layer Sequencer](./sequencing.md) | Staggering selected layers in time.                                      |
| [Loops](./loop.md)                 | Repeating an animation beyond its keyframes with a loop expression.      |
| [Timing](./timing.md)             | Match layer cadence or snap, reverse, retime and hold selected keys. |
| [Anchor Point](./anchor-point.md)  | Moving a layer's anchor without the layer moving on screen.              |
| [Align & Distribute](./align.md)   | Direct alignment and spacing for layers or supported shape groups.             |
| [Install](./install.md)            | Installing, updating, uninstalling and troubleshooting.                  |

[Shape Layer Magic](./shape-layer-magic.md): Hidden in this version.

See also:

- [Known limitations](../LIMITATIONS.md) — what the tools deliberately will not do.
- [Roadmap](../ROADMAP.md) — what is next, and what is only being considered.

## Finding your way around the panel

The About dialog keeps keyboard focus inside. Use Escape or Close to return
to its button. In Dynamics and Loops, [Expression Composer](./expression-composer.md)
keeps the other stages when you apply or remove one. **Clear all expressions** removes all expressions on
the selected properties, including hand-written expressions. Review the
selection first. If a message reports a partial edit, use Undo.

Choose Motion or Transform. Below 460 px, use the Tool menu. At larger
widths, use the rail. Each workspace keeps its settings. Scroll the controls
while the action stays in view. Penner previews sample the selected function.

For contributors, see [Adding a tool](./adding-a-tool.md).

### Help on each tool

The <img src="assets/icons/info.svg" width="16" height="16" alt="Info icon"> button at
the top of every section opens a card with what the tool does, how to use it step
by step, and what is good to know. The card sits above the controls and closes with
the same button, the × or `Esc`.

### About

The <img src="assets/icons/help.svg" width="16" height="16" alt="Help icon"> button in
the panel header opens an About card with the version, the author, links to
[huoston.art](https://huoston.art/) and the
[GitHub repository](https://github.com/huoston/H-Toolbelt), and the license. Links
open in your normal browser rather than inside the panel. Close it with the × or
with `Esc`.

## A note on refusals

Most of the tools rewrite properties that already hold your work. Where the math
cannot provably cover a case, the tool skips it and tells you, rather than applying
something approximate that looks fine now and reveals itself as wrong much later.

So a message like `Expression on position: skipped (Ball) [ADBE AV Layer]` is not
an error. It is the tool declining a layer it cannot handle correctly, and naming
both the layer and its type so you can see exactly which one and why. Layer alignment can continue with eligible layers. Align refuses a whole
shape group batch if any selected group cannot be measured safely.
