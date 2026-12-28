# Expression Composer

Unreleased. Native acceptance is pending for [issue #1](https://github.com/huoston/H-Toolbelt/issues/1).

## Editing a property

Select animated numeric properties and open **Dynamics** or **Loops**. Use
**Refresh** after changing the selection or using Undo. The selection line
reports the last host read. The controls keep your choices as you switch tools.
Use **Apply dynamics**, **Apply Penner** or **Apply loop** to write settings.

Each property keeps its own other stages, even in a mixed selection. Use
**Remove Penner**, **Remove Dynamics** or **Remove Loop** to remove one stage.
The remaining configuration must pass its own guards. Removing an absent
stage changes nothing. Removing the last one clears the expression. An edit
that leaves a managed expression enables it, including on a previously disabled
managed property.

**Clear all expressions** is separate and also deletes external expressions,
including disabled ones. Review the selection before using it.

## Ownership and recovery

The v2 first line stores the version, keyframed base, Penner ID, Dynamics kind and parameters,
and Loop settings. A dash marks a missing stage. The complete source must match
the canonical generator, allowing only CR, LF and CRLF normalization. Editing a
comment or spacing can therefore make the expression ineligible.

Exact Composer v1 programs retain their original canonical body for recognition.
Inspection leaves them intact. An edit writes v2, preserving the v1 program
body for equivalent configurations without Penner. Only exact older standalone
Bounce, Elastic and Loop programs can also be adopted. This includes
custom positive Dynamics parameters that round-trip through the earlier decimal
formatter (up to ten fractional places, below 10²¹). Invalid, ambiguous,
unreadable, unknown-version and external expressions stay untouched. An edit
adopts eligible selected properties within the same Undo group. No background
conversion takes place.

Apply requires two or more keys and readable numeric samples. Locked layers,
unsupported types, unreadable expression text or enabled flags and failed speed
checks are skipped by name. The host prepares all eligible writes before opening
one Undo group. It checks the assignment and samples the result at both ends,
the midpoint and a frame outside each end. A failure triggers reverse-order
restoration of attempted edits, including enabled flags. If the message says
**Use Undo**, inspect the named targets and undo immediately. Sample checks
cannot prove every frame is valid.

OneD properties such as Rotation require a finite number. TwoD and ThreeD
require exactly two and three finite components, respectively. For spatial
properties the first vector establishes a width of two or three. All later
samples must match it, including evaluated samples after the edit.

## Time and motion

The host reads the [scripting property](https://ae-scripting.docsforadobe.dev/property/property/#propertyvalueattime)
with `valueAtTime(t, true)` before editing and `false` to evaluate the result.
The [expression language](https://helpx.adobe.com/after-effects/using/expression-language-reference.html)
uses one argument. On the property itself, `valueAtTime(t)` samples the
[keyframed input](https://community.adobe.com/questions-529/no-recursive-expression-right-72024).
Dynamics samples `velocityAtTime` one tenth of a frame before the most recent
key at the effective time. Native temporal easing remains part of the input.

With [Penner](./penner.md), resolve effective time, interpolate between
stored keys, add the Dynamics response at that time, then apply any loop
contribution. The original pre-expression velocity still scales Dynamics.
Penner alone requires no incoming speed. The host checks Hold and spatial
geometry on every interval and samples inside the first and last intervals
after a write.

Loop alone emits the same native call as before. With Dynamics or Penner, the original
first and last key times are untouched. Out maps only later times, In only
earlier times. The window contains all intervals for zero or the specified
number of intervals from the selected end, clipped to the track. Counts are
floored and capped at 1000. Negative or nonfinite input uses zero.

- **Cycle** repeats the composed window. Whole repeats outside the keys land
  on its start. A phase within 10⁻¹⁰ of a whole turn counts as exact.
- **Ping-Pong** alternates direction, including the oscillation. Each turn
  samples the corresponding endpoint.
- **Offset** adds the signed number of cycles times the base displacement from
  start to end. Only the base displacement accumulates.
- **Continue** omits the count. With Dynamics or Penner it extrapolates from the endpoint
  using the slope between samples 0.1 and 0.2 frames inside the adjacent segment.
  With Penner both probes use its curve. The interval must exceed 0.2 frames.
  A stationary segment or speed below 10% of the segment average fails
  preflight. Out lets the final response decay in real time. In has
  no earlier arrival. Curved segments can differ from native Continue.

A repeat can jump. With just two keys there may be no overshoot inside the
window. Repeating a window excludes the tail after its final key. Include a
moving interior key to see Dynamics repeat.

## Verification

For the complete [Penner validation](./penner.md#reproducible-validation)
use the `-Penner` switch and follow the [manual gate](./penner-gate.md).

Close After Effects and run `pwsh.exe -NoProfile -File scripts/validate-composer.ps1`
from the project root. The script replaces `dist`, runs the existing test,
typecheck and build chain, and checks both generated bundles. Receipts stay in
`LOCAL_DIAGNOSTICS/P22_<timestamp>`. Each run records the generated width
branches and checks all five property types. The host guard rejects ungrouped
conditional chains because native ExtendScript returned width 2 for OneD in
After Effects 27.0.1x10. Node evaluates that chain as 1. Controlled samples
use linear keys, reported Rotation readings and explicit native-call
substitutes. They cannot establish Adobe interpolation,
expression engine compatibility, panel behavior or Undo. Use the
[native gate](./expression-composer-gate.md) for those checks.
