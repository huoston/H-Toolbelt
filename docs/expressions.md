# Dynamics

Choose **After keyframes** for the six responses below. **Between keyframes**
opens [Penner](./penner.md), which can overshoot even with Easy Ease.
Combining them leaves Dynamics scaled by the original incoming velocity.
Penner changes only the base interpolation.

## What it does

Writes a bounce or elastic expression onto the properties you have selected
from the **Dynamics** section of the Motion tab. Both effects measure the
property's velocity going into each keyframe and add a decaying oscillation scaled
by it, so the overshoot inherits the speed of your animation instead of being a
fixed nudge. Apply a new preset to replace the existing Dynamics stage.

Parameters are baked into the generated expression text — no Expression Controls
are added to your layer.

## How to use

1. Select one or more **animated properties** in the timeline (click the property
   name, e.g. `Position`, not the layer).
2. Make sure the keyframes are reached at speed: Linear, or an In curve from
   [Easings](./easings.md).
3. Choose the effect and intensity. Confirm with **Apply dynamics**.

Use **Remove Dynamics** to keep Penner and Loop. Choose **Refresh** to inspect the
selection. **Clear all expressions** also deletes hand-written expressions.
See [Expression Composer](./expression-composer.md) for ownership, migration
and recovery rules. Native acceptance is pending.

## Options

The diagram illustrates the selected response. Browsing the six settings leaves AE unchanged.

| Preset         | Kind    | Amplitude | Frequency | Decay |
| -------------- | ------- | --------- | --------- | ----- |
| Bounce Soft    | bounce  | `0.05`    | `2`       | `8`   |
| Bounce Medium  | bounce  | `0.1`     | `2.5`     | `6`   |
| Bounce Hard    | bounce  | `0.18`    | `3`       | `4`   |
| Elastic Soft   | elastic | `0.05`    | `1.5`     | `7`   |
| Elastic Medium | elastic | `0.12`    | `2`       | `4`   |
| Elastic Hard   | elastic | `0.18`    | `2.5`     | `3.5` |

Amplitude is the strength of the overshoot, as a fraction of the sampled velocity.
Frequency is oscillations per second. Decay is how fast the oscillation dies out;
higher settles sooner. The two Medium presets are the values v0.1.0 applied by
default.

**Bounce** rectifies the oscillation so every lobe pushes the same way — an
object hitting a floor never passes through it. **Elastic** leaves it signed, so
it overshoots to both sides.

## When it refuses (and why)

The host reports skipped targets by layer, property and match name.

| Message                                          | Why                                                                                                    | What to do                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `Open a composition first.`                       | No composition is active.                                                                               | Open or select a comp.                                                   |
| `Select one or more animated properties first.`   | No property is selected — selecting a *group* such as `Transform` does not count as choosing a target.  | Click the property name itself in the timeline.                          |
| `Needs 2+ keyframes`                              | The effect scales the velocity into a keyframe. With fewer than two there is nothing to measure, so the expression would be inert. | Add a second keyframe.        |
| `Arrival is eased — needs Linear or an In curve into the keyframe` | The overshoot is scaled by the speed going into each keyframe. After Easy Ease or any Out / In-Out curve that speed is zero, so the effect would be invisible. | Set the keyframes' incoming ease to Linear (or apply Linear or an In curve from Easings), then apply again. |
| `Could not read keyframe values`                  | The arrival is measured before applying, and After Effects would not hand over the values.              | Unusual; please open an issue.                                           |
| `External expression preserved` | External text is protected even when disabled. | Leave it intact or select another property. |
| `Invalid, modified or ambiguous H-Toolbelt expression refused` | The complete program could not be verified. | Inspect the source before editing manually. |
| `Property does not accept expressions`            | After Effects reports the property cannot take one.                                                     | Nothing to do for that property.                                         |
| `Unsupported property type`                       | Not a 1D/2D/3D numeric property — colors, masks, shape paths and text documents are excluded.           | Apply to a numeric property such as Position, Scale, Rotation, Opacity.  |
| `Unknown effect or invalid parameters: X`                               | An unrecognized effect id reached the host.                                                             | Should not happen from the panel; please open an issue.                  |

When only some of a property's arrivals are eased, it still gets the effect and the
message reports how many arrivals are eased. Expect little or no overshoot
at those keys.

Very short segments (for Easy Ease, under about 9 frames) still keep a little speed,
so they bounce weakly instead of being skipped.

For **Clear all expressions**:

| Message                                     | Why                                                    |
| ------------------------------------------- | ------------------------------------------------------- |
| `Select one or more properties first.`      | No property selected.                                   |
| `No expressions to clear in the selection.` | None of the selected properties carried an expression.  |
| `Cleared N expressions`                     | Success.                                                |

## Playback

Dynamics samples the incoming velocity one tenth of a frame before the latest
key. Before the first key there is no arrival. A repeating Loop uses the
effective time in its window. To see a repeated bounce, include a moving key
inside the window. See [time and motion](./expression-composer.md#time-and-motion).
