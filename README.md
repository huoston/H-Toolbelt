# H-Toolbelt

[![License: GPL-3.0-or-later](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)](./LICENSE)
[![Platform: After Effects](https://img.shields.io/badge/host-After%20Effects-9999FF.svg)](https://www.adobe.com/products/aftereffects.html)
[![Version: 0.2.0](https://img.shields.io/badge/version-0.2.0-brightgreen.svg)](https://github.com/huoston/H-Toolbelt/releases)

A motion-design toolbelt for Adobe After Effects — a single CEP panel that bundles
several everyday automation tools behind one dockable interface.

The local workspace shows one tool at a time. Pick Motion or Transform,
then use the side rail or the compact Tool list. Switching tools keeps
your settings. Review the selected keys before **Apply easing**. Choose
**Each segment** for independent pairs or **Pass through** for continuous
rates across a run. See the [support limits](./docs/easings.md).
These changes await native validation and are unreleased.

## What's inside

### <img src="docs/assets/icons/tab-motion.svg" width="16" height="16" alt="Motion tab icon"> Motion

- **[Easings](./docs/easings.md)** — Shapes the timing between keyframes with a
  curve, using After Effects' own keyframe easing — no expressions.
- **[Dynamics](./docs/expressions.md)** — Choose **After keyframes** for a
  velocity-driven response or **Between keyframes** for nine [Penner
  easings](./docs/penner.md) across every adjacent interval. Preview first,
  then apply explicitly.
- **[Layer Sequencer](./docs/sequencing.md)** — Staggers the selected layers in
  time, one after another.
- **[Loops](./docs/loop.md)** — Repeats the keyframed animation of a property beyond
  its keyframes, with a loop expression.
- **[Timing](./docs/timing.md)** — Apply Posterize Time to selected layers or
  snap, reverse, retime and hold explicitly selected keys. Requires AE 22+.
  Implemented in development, awaiting the [native gate](./docs/timing-gate.md).

### <img src="docs/assets/icons/tab-transform.svg" width="16" height="16" alt="Transform tab icon"> Transform

- **[Anchor Point](./docs/anchor-point.md)** — Click one of nine points to move
  the pivot immediately on each eligible selected layer using its own bounds.
  One Undo reverses the batch.
- **[Align & Distribute](./docs/align.md)** — Click any of six alignments or two
  distributions to move layers or supported top-level groups on one shape layer.
  Comp and Selection only set the reference. Groups use path bounds excluding
  strokes and effects. See the [native gate](./docs/align-gate.md).

## Help inside the panel

Every section has an <img src="docs/assets/icons/info.svg" width="16" height="16" alt="Info icon">
button that opens a card with what the tool does, how to use it step by step, and
what is good to know.

## Install

1. Download the `.zxp` from the [latest release](https://github.com/huoston/H-Toolbelt/releases/latest).
2. Install it with the free [ZXP/UXP Installer](https://aescripts.com/learn/zxp-installer/).
3. Open it in After Effects from **Window → Extensions → H-Toolbelt**.

The [install guide](./docs/install.md) also covers updating, uninstalling and
troubleshooting.

## Compatibility

- **After Effects 18.4 (2021) or later**, on Windows and macOS. It runs offline.

Earlier versions are not supported because the panel needs the CEP 11 runtime
(Chromium 88), which After Effects gained in 18.4.

## In development

- **[Expression Composer](./docs/expression-composer.md)** combines Penner, Dynamics and Loop
  in one expression with separate Apply and Remove actions. The owner confirmed
  Composer in AE. See the [extended checks](./docs/expression-composer-gate.md).
  [Issue #1](https://github.com/huoston/H-Toolbelt/issues/1)
- **Back, Elastic and Bounce** support In, Out and In-Out even with Easy Ease.
  The owner confirmed the short [Penner gate](./docs/penner-gate.md) for [issue #2](https://github.com/huoston/H-Toolbelt/issues/2).
- **[Shape Layer Magic](./docs/shape-layer-magic.md)** is hidden until the Shapes tab
  has more tools.

## Documentation

| Page                                  | What it covers                                                                         |
| ------------------------------------- | -------------------------------------------------------------------------------------- |
| [Usage guides](./docs/README.md)      | One page per tool: steps, options with their real defaults, and every refusal message. |
| [Install guide](./docs/install.md)    | Installing, updating, uninstalling and troubleshooting.                                |
| [Known limitations](./LIMITATIONS.md) | What the tools deliberately will not do, and why.                                      |
| [Roadmap](./ROADMAP.md)               | What is committed for the next release, and what is only being considered.             |
| [Changelog](./CHANGELOG.md)           | What changed in each version.                                                          |
| [Contributing](./CONTRIBUTING.md)     | Building from source, the check suite, and how to submit changes.                      |

## Build from source

Requires [Node.js](https://nodejs.org/) 20 LTS (or newer) and
[Yarn](https://classic.yarnpkg.com/) (classic).

```bash
yarn install       # install dependencies
yarn build         # minified release build in dist/cep
yarn build:debug   # unminified build with sourcemaps, for development
yarn zxp           # build and package a signed .zxp into dist/zxp/
yarn dev           # run the panel with hot-module reload for development
```

Builds clear `dist/` and leave the CEP link alone. Close After Effects before
rebuilding a linked checkout, since the panel reads the output directly.
To install a verified development build, check the local extension entry first.
Run `yarn symlink` from the permanent checkout only if the entry is absent.
The plugin can replace a link to another checkout.
The distribution check verifies the panel, styles, host and manifest resources.
The two CEP icons are checked in. To regenerate them from the Motion SVG on
Windows, run `./scripts/render-icons.ps1` in PowerShell at the project root.

Checks:

```bash
yarn test          # shared modules and simulated host properties
yarn typecheck     # type-check the ExtendScript host and the Svelte UI
yarn smoke         # debug build + bundle symbol check + host ES3 check
```

For the full Composer, Penner, Align and Anchor checks, install the locked Worker dependencies in
`telemetry` as well. Close After Effects and run
`pwsh.exe -NoProfile -File scripts/validate-composer.ps1 -Penner` from the root.
The last build is the minified panel. Local receipts stay in `LOCAL_DIAGNOSTICS`.

On Windows, Vitest uses threads to avoid temporary module writes by the fork
transport on mounted drives. Test selection and isolation are unchanged.

To load an unsigned development build, enable CEP `PlayerDebugMode` for your
After Effects CSXS version, then open **Window → Extensions → H-Toolbelt**.

## License

Distributed under the **GNU General Public License v3.0 or later**
(`GPL-3.0-or-later`). See [LICENSE](./LICENSE) for the full text.

## Author

Dr. Huoston Rodrigues — <https://huoston.art/>

The same credit, the project links and the license are available inside the panel
from the <img src="docs/assets/icons/help.svg" width="16" height="16" alt="Help icon">
button in its header.
