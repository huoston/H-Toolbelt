# Loops

## What it does

Repeats the keyframed animation of a property beyond its keyframes, with a loop
expression. A Loop by itself uses the native call. When a Dynamics preset
is present, the loop includes its response. Keyframes stay unchanged.

Continue disables the keyframe count and omits it from the host call.

## How to use

1. In the timeline, select an animated property by its name, with two or more
   keyframes.
2. Pick a loop type and a direction: Out repeats after the last keyframe, In before
   the first.
3. Optional: Keys limits how much of the animation loops, counted from the end for
   Out or from the start for In (1 = two keyframes). 0 loops everything. Continue
   does not use it.
4. Click **Apply loop**, then play past the last keyframe (Out) or before the first (In).
   The layer must extend beyond the animation, or there is nothing to see.

Use **Remove Loop** to keep Dynamics. Choose **Refresh** to inspect the
selection. **Clear all expressions** also deletes hand-written expressions.
See [Expression Composer](./expression-composer.md) for ownership, migration
and recovery rules. Native acceptance is pending.

## Options

### Type

The default is **Cycle**.

| Type      | What it does |
| --------- | ------------ |
| Cycle     | Plays the animation again from the start. Different endpoint values can cause a jump. |
| Ping-Pong | Plays it forwards, then backwards, and repeats. |
| Offset    | Repeats it, each time starting where the previous one ended. Good for walks, steps and rotation that keeps adding up. |
| Continue  | Keeps moving forever at the speed of the last keyframe (Out) or the first (In). That keyframe must not be eased; otherwise there is no speed to continue and the property is skipped with a message. |

### Direction

The default is **Out**.

| Direction | What it does                     | What it leaves alone                 |
| --------- | -------------------------------- | ------------------------------------ |
| Out       | Loops after the last keyframe.   | Everything before the last keyframe. |
| In        | Loops before the first keyframe. | Everything after the first keyframe. |

### Keys

How much of the animation loops, counted from the end for Out or from the start for
In. `1` means two keyframes. The default, `0`, loops everything. The field is
disabled for Continue, which replays nothing and has no segment to count.

## When it refuses (and why)

The host reports skipped targets by layer, property and match name.

| Message | Why | What to do |
| ------- | --- | ---------- |
| `Open a composition first.` | No composition is active. | Open or select a comp. |
| `Select one or more animated properties first.` | No property is selected — selecting a *group* such as `Transform` does not count as choosing a target. | Click the property name itself in the timeline. |
| `Property does not accept expressions` | After Effects reports the property cannot take one. | Nothing to do for that property. |
| `External expression preserved` | External text is protected even when disabled. | Leave it intact or select another property. |
| `Invalid, modified or ambiguous H-Toolbelt expression refused` | The complete program could not be verified. | Inspect the source before editing manually. |
| `Needs 2+ keyframes` | A loop replays the span between keyframes. With one keyframe it would return a constant, and the property would look untouched. | Add a second keyframe. |
| `Unsupported property type` | Not a 1D, 2D or 3D numeric property — colors, masks, shape paths and text documents are excluded. | Apply to a numeric property such as Position or Rotation. |
| `Last keyframe is eased — Continue needs speed (make it Linear)` | Continue Out keeps the speed of the last keyframe. After an eased arrival that speed is close to zero, so nothing would move. | Make that keyframe Linear, then apply again. |
| `First keyframe is eased — Continue needs speed (make it Linear)` | Continue In keeps the speed of the first keyframe. An eased departure has almost none, so nothing would move. | Make that keyframe Linear, then apply again. |
| `Could not read keyframe values` | Continue measures that keyframe before applying, and After Effects would not hand over the values. | Unusual; please open an issue. |
| `Unknown loop type: X` | An unrecognized loop type reached the host. | Should not happen from the panel; please open an issue. |
| `Unknown loop direction: X` | An unrecognized direction reached the host. | Should not happen from the panel; please open an issue. |

For **Clear all expressions**:

| Message                                     | Why                                                    |
| ------------------------------------------- | ------------------------------------------------------ |
| `Select one or more properties first.`      | No property selected.                                  |
| `No expressions to clear in the selection.` | None of the selected properties carried an expression. |
| `Cleared N expressions`                     | Success.                                               |

## Playback

Out affects only times after the last key, In only times before the first.
Continue ignores the count. The endpoint guard rejects speed below 10% of
the segment average, no movement and unreadable samples. A short eased segment
can still pass this check. See [exact boundaries, Offset and Continue](./expression-composer.md#time-and-motion).
