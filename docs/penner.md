# Penner easings

In **Motion → Dynamics → Between keyframes**, select one or more animated
properties by name. Choose a family and direction. The preview samples
normalized time and value, including excursions outside 0–1. Only **Apply
Penner** writes the choice. Every adjacent pair on each eligible property
uses that preset. Selecting individual keys is unnecessary.

| Family | In | Out | In-Out |
| --- | --- | --- | --- |
| Back | Pull back before departure | Pass the target before settling | Both |
| Elastic | Growing oscillations | Decaying oscillations | Oscillations at both ends |
| Bounce | Rising bounces | Shrinking bounces | Bounces at both ends |

**Apply Penner** replaces the current preset. **Remove Penner** restores
the native base and keeps Dynamics and Loop when present. Refresh to see
each property's stages. The remaining configuration must still pass its
checks. Removing the last stage clears the expression. One Undo reverses
a batch. External expressions, including disabled text, are protected.
**Clear all expressions** also deletes external work.

## Choosing a tool

- **Easings** edits native temporal interpolation using 23 Bézier presets
  or a custom curve. Those settings remain stored while Penner is active.
- **Between keyframes** replaces the evaluated base using key times and
  values. Easy Ease is fine. Penner has no velocity requirement of its own.
- **After keyframes** adds [Dynamics](./expressions.md) using incoming
  pre-expression velocity. An eased arrival can have too little energy
  even when the Penner curve moves quickly.
- **Loops** maps time first. Cycle, Ping-Pong and Offset replay the composed
  signal. Offset accumulates base displacement. Continue uses a one-sided
  estimate from the active base. See [Composer](./expression-composer.md)
  for endpoint checks and v1 adoption.

## Support

Use two or more keys on numeric OneD, TwoD or ThreeD properties, including
straight spatial layer Position. A 2D layer may have a constant third
component. Each used spatial handle must lie on its segment. The check is
conservative about exact collinearity. Roving keys, spatial auto-Bézier,
unreadable geometry, changing Z on a 2D layer and Hold intervals are refused.
Color, Shape, Text, Marker and other nonnumeric types are unsupported.
An unsafe interval skips the property. No keys, tangents or eases are written.

## Evaluation

For each interval, `u = (sampleTime - startTime) / (endTime - startTime)`.
Each component is `startValue + (endValue - startValue) * E(u)`. This
handles decreasing, reversed and constant segments. At a key the base
returns its stored value. Outside the keys it holds the nearest endpoint
unless Loop contributes. Dynamics may continue after the final key.
Intervals are independent. No pass-through or velocity matching is implied.

The [classic equations](https://github.com/robertpenner/classic-easing)
use Back strength 1.70158, multiplied by 1.525 for In-Out. Elastic uses
unit amplitude and period 0.3, or 0.45 for In-Out. Its exact endpoint
corrections leave the neighboring oscillations intact. Bounce Out joins
parabolas at 4/11, 8/11 and 10/11. In reflects Out. In-Out joins two
half-height curves. These settings are fixed. See also
[Robert Penner's easing functions](https://robertpenner.com/easing/).

Normalized evaluation rejects nonfinite and out-of-domain inputs.
Endpoints are tested exactly. Interior reference tests use 12 decimal
places for normalized samples and 10 for interpolated scalars. Built
expression samples require absolute error below 1e-8. Floating-point
rounding and AE display precision can differ. Output is unclamped.
Individual AE properties can limit the result.

## Reproducible validation

On Windows with After Effects closed, use Node 20 or later, Yarn Classic
and the installed dependencies from both locked workspaces. From the root run

```powershell
pwsh.exe -NoProfile -File scripts/validate-composer.ps1 -Penner
```

The run reads source, configuration and synthetic fixtures. No project
file, GPU or Adobe installation change is needed. Allow a few minutes of
CPU time with the repository's Vitest worker defaults. It checks tests,
host, UI and Worker types, then debug integrity, smoke and generated code
before replacing dist with the minified build and repeating the applicable
checks. It leaves the existing CEP link alone.

Each run creates `LOCAL_DIAGNOSTICS/P24_PENNER_<timestamp>/` with
`manifest.json`, `summary.md`, `run.log` and `native-gate.md`.
A failed step exits nonzero. Inspect the retained log and rerun from the
start in a new receipt directory. Verify success and matching build IDs
before the [manual AE gate](./penner-gate.md). Native acceptance is pending.
