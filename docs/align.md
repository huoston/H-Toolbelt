# Align & Distribute

Select layers or select **whole group rows** under Contents in one shape
layer. Choose **Comp** (default) or **Selection**. Click a button or activate it
with the keyboard. Each action reads the selection at the current frame and
moves immediately. Center followed by Middle makes two independent moves.
Undo each separately. Changing the reference, selection or workspace does
nothing to the artwork.

| Action | Comp | Selection |
| --- | --- | --- |
| Left, Center, Right | Match the frame's left, horizontal center or right | Match the same line of the original union of target bounds |
| Top, Middle, Bottom | Match the frame's top, vertical center or bottom | Match the same line of the original union |
| Horizontal or Vertical | At least two targets. The outside edges meet the frame. | At least three targets. The two extreme centers stay fixed. |

Distribution spaces centers evenly on one axis. Equal centers use input order
as the tie breaker. Different widths or heights can produce unequal edge gaps.
All actions preserve the other composition axis. A repeated action already in
place leaves the Undo history alone. Results describe the last action and its
scope. There is no ongoing constraint.

## Whole layers

The tool projects the four corners of the layer source rectangle through its
anchor, position, scale and rotation. It measures all eligible targets first.
Animated Position tracks shift by a constant vector at their existing key
times. Unsupported layers are skipped with a reason. This includes cameras,
lights, 3D and parented layers, separated Position, enabled Position expressions
and missing or empty source rectangles.

## Shape groups

**Shape groups use path bounds; strokes and effects are excluded.** These are
axis-aligned geometric bounds in composition space. Stroke width, caps, joins,
shadows, blur and other paint or render extents do not contribute. Fills,
strokes and gradient paints may be animated.

Select top-level groups directly under one layer's Contents. Each must have
one of the following paths, with static geometry and no expressions.

| Path | Supported parameters and representation |
| --- | --- |
| Rectangle | Size and intrinsic position, zero roundness. Exact projected half-extents. |
| Ellipse | Size and intrinsic position. Analytic ellipse with radii equal to half the dimensions. |
| Polygon | Integer point count from 2 through 10,000, outer radius and zero outer roundness. |
| Star | Same point range, alternating outer and inner radii, both roundness values zero. |
| Closed Bézier | At least two vertices and matching relative in/out tangents. Includes the closing segment. |

Polystars use their own position and rotation, starting at the top at zero
degrees. The point limit bounds work in the scripting host. For an ellipse
with radii `rx, ry`, each row `[a,b]` of the composed linear transform gives
the half-extent `sqrt((a rx)² + (b ry)²)`. No polygon sampling is involved.
For Béziers, transform vertices and controls into composition space, then
evaluate each cubic at endpoints and all interior derivative roots for X and
Y. The analytic shape models still require [native comparison](./align-gate.md).

Both transforms apply anchor subtraction, signed percentage scale, rotation
and position, in that order. Group transforms must be static and expression-free
with zero skew. The owner must be unlocked, unparented, 2D, with combined
Position and auto-orientation off. Its transform is sampled at the current time.
Unequal and negative scales are supported. The determinant magnitude must
exceed `1e-12 × max(1, largest absolute linear coefficient)²` for each matrix
and their composition. Only the layer's inverse linear transform converts the
desired displacement to group Position units.

The group route requires stable composition and layer IDs (AE 22+) and uses
the indexed Contents path. Selecting the owner alone uses the layer route.
Path or vertex selections, mixed selections, groups on different layers,
nested groups, compound paths and open paths are refused. A modifier in a
selected group or the layer's root Contents blocks the batch, including
Repeater, Merge Paths, Trim Paths, Offset Paths, Pucker & Bloat, Wiggle Paths,
Wiggle Transform, Zig Zag and unknown filters. This applies even to disabled
modifiers. No fallback moves the owning layer.

The host snapshots all selected Positions, validates the whole plan and
resolves the targets again before opening Undo. Only selected group Transform
Position values change. The tolerance is 0.001 comp px per edge for bounds
and no-op displacements, and 0.001 layer units per Position component for
readback. These are internal checks against the model. On a write or
verification failure the host restores attempted positions in reverse order.
If restoration fails, the panel names the affected group. Use Undo and check
the artwork before repeating.

## Validation contract

From the project root on Windows with PowerShell 7, existing Node, Yarn Classic
and both locked dependency trees, close AE and run

```powershell
pwsh.exe -NoProfile -File scripts/validate-composer.ps1 -Align
```

The command uses repository sources and synthetic fixtures. No AEP or GPU is
needed. Allow a few minutes with the project's normal Vitest worker settings.
It runs unit, substitute host, bridge and UI binding tests, host, UI and Worker
typechecks, debug smoke and the release build. Both builds replace `dist`,
check distribution integrity and run the ES3, regex and conditional guards
and generated easing, Composer and Align checks. The final panel is `dist/cep`.

Each run creates `LOCAL_DIAGNOSTICS/P23_ALIGN_V2_<timestamp>/` with
`manifest.json`, `summary.md`, `run.log` and `native-gate.md`. A failed step
stops with a nonzero exit. Keep the receipt and rerun from the beginning.
The [native gate](./align-gate.md) remains separate from Node validation.

## References

- [Adobe shape layers and group transforms](https://helpx.adobe.com/after-effects/using/overview-shape-layers-paths-vector.html)
- [Adobe shape creation and parametric paths](https://helpx.adobe.com/after-effects/using/creating-shapes-masks.html)
- [Scripting match names](https://ae-scripting.docsforadobe.dev/matchnames/layer/shapelayer/), [Shape vertices and tangents](https://ae-scripting.docsforadobe.dev/other/shape/)
- [Layer selection and IDs](https://ae-scripting.docsforadobe.dev/layer/layer/), [property indexing](https://ae-scripting.docsforadobe.dev/property/propertybase/)
