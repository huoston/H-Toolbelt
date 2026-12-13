# Easing

## How to use

1. Select keyframes in the timeline and choose Motion → Easing. Use Refresh
   after changing the selection. Review the property, key count, groups and
   skips. A changed target discovered at Apply requires another review.
2. Each segment repeats the curve on each adjacent pair. For keys 1, 3 and 4,
   only 3–4 qualifies. Pass through needs at least three consecutive keys per
   run. It adapts internal curves, keeping the rate continuous where possible.
3. Choose a curve family. Linear and Easy Ease have no direction. For the
   other families select In, Out or In-Out. Drag a handle or tab to it.
   Arrows edit X and Y by 0.01, Shift by 0.1. Home and End set the last
   axis to its bounds. Expand Control points for the coordinates.
4. Curve shows the normalized reference. Sequence plots normalized cumulative
   absolute change against elapsed seconds for one moving run. Descending
   changes also add to this total. The plan precedes native adjustments.
5. Press **Apply easing** and read the result. Wait for pending edits.
   Use Undo if recovery reports a possible partial change.

## Library

The panel opens on Easy Ease. Selecting a curve only changes the editor.

| Preset       | Curve (x1, y1, x2, y2) | What it does                                     |
| ------------ | ---------------------- | ------------------------------------------------ |
| Linear       | `0, 0, 1, 1`           | Constant speed from start to end.                |
| Easy Ease    | `0.333, 0, 0.667, 1`   | Gentle acceleration then deceleration.           |
| Sine In      | `0.12, 0, 0.39, 0`     | Gradual acceleration from zero velocity.         |
| Sine Out     | `0.61, 1, 0.88, 1`     | Gradual deceleration to zero velocity.           |
| Sine In-Out  | `0.37, 0, 0.63, 1`     | Gentle acceleration then deceleration.           |
| Quad In      | `0.11, 0, 0.5, 0`      | Accelerates from zero velocity.                  |
| Quad Out     | `0.5, 1, 0.89, 1`      | Decelerates to zero velocity.                    |
| Quad In-Out  | `0.45, 0, 0.55, 1`     | Acceleration until halfway, then deceleration.   |
| Cubic In     | `0.32, 0, 0.67, 0`     | Starts slow, then accelerates quickly.           |
| Cubic Out    | `0.33, 1, 0.68, 1`     | Starts fast, then decelerates slowly.            |
| Cubic In-Out | `0.65, 0, 0.35, 1`     | Slow start and end, fast in the middle.          |
| Quart In     | `0.5, 0, 0.75, 0`      | Long slow start, then strong acceleration.       |
| Quart Out    | `0.25, 1, 0.5, 1`      | Strong start, then a long deceleration.          |
| Quart In-Out | `0.76, 0, 0.24, 1`     | Strong acceleration, then strong deceleration.   |
| Quint In     | `0.64, 0, 0.78, 0`     | Very slow start, then sharp acceleration.        |
| Quint Out    | `0.22, 1, 0.36, 1`     | Very fast start, then a long soft landing.       |
| Quint In-Out | `0.83, 0, 0.17, 1`     | Long ease at both ends, very fast in the middle. |
| Expo In      | `0.7, 0, 0.84, 0`      | Slow start, then rapid acceleration.             |
| Expo Out     | `0.16, 1, 0.3, 1`      | Rapid deceleration to a slow end.                |
| Expo In-Out  | `0.87, 0, 0.13, 1`     | Rapid acceleration and deceleration.             |
| Circ In      | `0.6, 0.04, 0.98, 0.335` | Slow start, then an abrupt rise at the end.      |
| Circ Out     | `0.075, 0.82, 0.165, 1` | Abrupt start, then a gradual settle.             |
| Circ In-Out  | `0.85, 0, 0.15, 1`     | Abrupt change of speed through the middle.       |

## Support and refusals

### Identifying Position

Select **Transform → Position** on a 2D layer, including a shape layer.
Position inside a shape group uses a different coordinate system and is
unsupported. Combined layer Position must be spatial with dimensions joined.
Separated numeric axes use the scalar path.

The panel checks the [layer's 3D switch](https://ae-scripting.docsforadobe.dev/layer/avlayer/#avlayerthreedlayer),
the [Transform hierarchy](https://ae-scripting.docsforadobe.dev/matchnames/layer/avlayer/#transform)
and the [property type](https://ae-scripting.docsforadobe.dev/property/property/#propertypropertyvaluetype)
independently. The previous filter accepted only TwoD_SPATIAL and two values.
Both spatial enums now qualify on a verified 2D layer. The snapshot retains
all two or three numeric components. A third component must stay constant
across a run. Any nonzero targeted tangent, including depth, excludes the run.

For two adjacent supported keys, **Each segment** enables **Apply easing**.
Pass through needs three. If disabled, read the reason by the button.
Choose **Refresh** and expand **Selection diagnostics** for the local layer,
group path, host type, separation, values, interpolation, tangents and roving.
This view performs no edits or network requests. Review names and values
before sharing any diagnostic text.

Use numeric scalar keys or 2D Position with zero spatial handles on the
targeted segments. Nonzero handles may describe a curve and are refused.
HOLD or an unsupported tangent excludes the run. Linked temporal handles,
roving, expressions, invalid reads and unsupported types can exclude an
entire property. An isolated key never expands the selection.

Pass through uses signed scalar rates or spatial speed. Interior rates use
the harmonic mean of adjacent secants capped at 1.5 times the smaller
magnitude. One-third influences keep time affine. Outer rates follow the
reference within the same monotonicity bound. Pauses, reversals and sharp
corners require a stop. No path, value or time setter is used. Each segment
keeps independent endpoint rates and may have a velocity jump.

Native handle constraints and precision still require an AE check. Avoid
repeating an edit with an unknown outcome. See [limitations](../LIMITATIONS.md).
