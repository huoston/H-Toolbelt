# Align v2 native gate

Use disposable artwork. Keep After Effects closed during automated validation.
Once the release bundle is ready, open After Effects normally. Record the AE
version, build ID and result of each step. A failed step needs the exact
selection, expected and actual values, panel message and Undo result.

1. Open About and check that UI and Host both match the receipt's build ID.
2. Choose Comp and a 2D layer off both center lines. Click Center, then Middle.
   Each click moves immediately on one axis with no Apply button. Undo twice,
   checking one move at a time. Toggle Comp and Selection and switch workspaces.
   Nothing should move. Check keyboard focus and Enter or Space on a button.
3. Make four top-level rectangle groups in one shape layer with different X
   and uneven Y centers. Select three **group rows** under Contents. Choose
   Selection and click Left. Check their left edges, the reported layer name,
   the untouched fourth group and unchanged layer transforms. Undo. Distribute
   vertically and check that the extremes stay fixed and the middle center
   lands halfway between them. Undo once.
4. Give the layer and one group nonzero anchors, rotate the 2D layer and use
   unequal X and Y scales. Select only that group. Click Comp and then Right.
   The path should touch the right frame edge, with no vertical displacement.
   A stroke may extend past it. Undo once.
5. Add Repeater to one selected group. Check that the message identifies the
   filter and no group or layer changes. Repeat with Repeater at root level.

## Optional numerical comparisons

Create separate disposable shape layers with just one group, solid fill,
no strokes or effects, and identity layer transforms at the origin. Compare
the group path edges with the layer's scripting `sourceRectAtTime(time, false)`
before and after aligning. Use this reference only for isolated fixtures.
Record differences in comp pixels and investigate any edge error above 0.001 px.
For transformed layers, bake the **fixture design** into the group's parameters
on a separate identity layer when equivalent, or compare against independent
projected control points. Rotating a layer's local bounding box overestimates
curved paths.

| Fixture | Check |
| --- | --- |
| Rectangle 80 × 40 at [10, 20] | Bounds [-30, 50] × [0, 40] before group transforms |
| Ellipse 100 × 40, group rotation 45°, scale [-150, 50]% | Compare both half-extents with √((75² + 10²)/2). Report any native curve difference. |
| Triangle and five-point star | Compare the first outer point at zero rotation, then intrinsic rotation 30° and both winding directions. |
| Closed two-vertex path [10, 10] to [30, 10] | Set first outgoing and second incoming tangents to [0, 20], others to zero. Maximum Y is 25. Repeat after rotation and reflection. |
| Different sizes and tied centers | Check center spacing, stable selection order, both axes and both references. Repeat an unchanged action and check the Undo history. |
| Animated layer Position | Compare key count, relative motion, interpolation, tangents and easing before and after moving and undoing. |
| Animated fill, animated path, fractional star, nested group, mixed selection | Only animated fill should pass. Check path and vertex selections separately for refusal. |
