# Anchor Point

## What it does

One click moves the pivot on every eligible selected layer. Each layer uses
its own bounding box at the current frame. For example, **Bottom center**
places each pivot halfway along that layer's bottom edge. Unselected layers
stay untouched.

- **Static artwork** stays in place through Position compensation, including
  on rotated and scaled layers.
- **Animated Position** shifts by one constant offset. The path keeps its
  shape, key count, timing and eases. Animated rotation or scale uses the
  new pivot, so other frames may look different.

## How to use

1. Select whole layer rows in the timeline. Deselect groups under Contents.
2. Park the playhead on the frame to measure.
3. Click a grid button or focus it and press Enter or Space. The edit runs
   immediately. Check the message for applied and skipped targets.
4. To reverse the entire batch, focus the timeline and use Undo once. Each
   subsequent edit has its own Undo step.

Selecting any **shape group** under Contents switches the entire operation to
groups. A refusal leaves the owning layer alone. Anchor Point still requires
exactly one top-level group in each shape layer, with a static transform,
zero rotation and nonzero scale. Align's multi-group support is separate.

## Grid actions

The buttons follow reading order.

| Cell | Position       | Cell | Position        | Cell | Position        |
| ---- | -------------- | ---- | --------------- | ---- | --------------- |
| ↖    | `top-left`     | ↑    | `top-center`    | ↗    | `top-right`     |
| ←    | `middle-left`  | •    | `center`        | →    | `middle-right`  |
| ↙    | `bottom-left`  | ↓    | `bottom-center` | ↘    | `bottom-right`  |

The diagram starts at Center and illustrates the last request, even if some
targets were skipped. It never reads the selection. Changing focus, selection
or workspace leaves the artwork alone. The grid stays disabled while waiting
for After Effects, including after the five-second notice. If the outcome is
unknown, inspect the project before repeating an edit.

## When it refuses (and why)

Refusal messages name the layer and its `matchName`, so an unexpected refusal
identifies itself — for example
`Expression on position: skipped (Ball) [ADBE AV Layer]`.

The panel shows the host's counts and distinct reasons, for example
`Applied to 2 layer(s); skipped 1: <reason>`. An anchor already at the
requested point counts as skipped. Follow any recovery warning to use Undo.

### Layer mode

| Message                                          | Why                                                                                            | What to do                                                                 |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `Open a composition first.`                       | No composition is active.                                                                       | Open or select a comp.                                                      |
| `Select one or more layers first.`                | Nothing is selected.                                                                            | Select at least one layer.                                                  |
| `Camera/Light has no bounds`                      | Cameras and lights have no source rectangle at all.                                             | Nothing to do — these layers have no bounding box to anchor to.             |
| `Animated anchor: skipped`                        | The anchor has keyframes or an enabled expression. | Use a static anchor. |
| `Expression on position: skipped`                 | An expression would override the write, so the tool would report success while nothing moved.   | Disable or bake the expression, apply, then restore it.                     |
| `Anchor already at this point: skipped`           | Not a failure — the anchor is already there, so there is nothing to change.                      | Nothing.                                                                    |
| `Separated position dimensions: skipped`          | Position is split into separate X/Y properties, which a combined write cannot reach.            | Re-join dimensions, apply, then separate again if you need to.              |
| `Unreadable position keyframes: skipped`          | After Effects would not hand over the keyframe values.                                          | Unusual; please open an issue with the `matchName` shown.                   |
| `3D rotation not supported yet: skipped`          | A 3D layer with X/Y rotation or orientation. The 2-D compensation does not cover it.            | Zero the X/Y rotation, apply, then restore. Z-only rotation works fine.     |
| `Empty layer (zero-size bounds)`                  | The layer measures zero by zero — an empty shape layer, or text with no glyphs at this frame.   | Add content, then apply.                                                    |
| `No bounding box available`                       | After Effects returned no usable rectangle for this layer.                                      | Check the layer has visible content at the current time.                    |
| `No bounding box available for unrecognized layer type` | Same, on a layer type this build does not know.                                          | Please [open an issue](https://github.com/huoston/H-Toolbelt/issues) with the `matchName` shown.         |
| `No transform group` / `No anchor/position properties` / `Unreadable transform values: skipped` | The expected transform properties were missing or unreadable. | Unusual; please open an issue with the `matchName` shown.                   |
| `Unknown anchor point: X`                         | An unrecognized point id reached the host.                                                      | Should not happen from the panel; please open an issue.                     |

### Shape group mode

Group mode is reported with the noun "shape group", e.g.
`Skipped 1 shape group(s): <reason>`.

| Message                                                            | Why                                                                                                     | What to do                                                        |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `No reliable bounding box for a group in a multi-group layer: skipped` | After Effects exposes no per-group bounding box. It can only be derived when the layer holds exactly one top-level group. | Split the groups into separate shape layers, or anchor the layer itself. |
| `Rotated group has no reliable bounding box: skipped`               | Un-rotating the layer's axis-aligned rectangle yields a box larger than the real content.                 | Zero the group's rotation, apply, then restore it.                 |
| `Not a shape layer: skipped`                                        | The selected group's owning layer is not a shape layer.                                                   | Select a group inside an actual shape layer.                       |
| `Animated anchor/position: skipped` / `Animated scale/rotation: skipped` | The group transform has keyframes or an enabled expression. | Use a static group transform. |
| `Zero group scale: skipped`                                         | A zero scale cannot be inverted.                                                                          | Give the group a non-zero scale.                                   |
| `No group transform` / `No group anchor/position` / `No shape contents` / `Unreadable group transform` | Expected shape properties were missing or unreadable.                  | Unusual; please open an issue.                                     |

## Notes and limitations

- **Text layers measure the glyphs drawn at the current frame.** With animated
  Source Text or text animators, the bounding box — and therefore the resulting
  anchor — is the one for *that* frame. Move the playhead to the frame you care
  about before applying.
- **The refusals are deliberate, not missing features.** Each one marks a case
  where the compensation would be wrong rather than merely unsupported. A layer
  that silently ends up in the wrong place is worse than one that says no.
- **Parenting needs no special handling.** The compensation keeps the layer's own
  transform output identical for every point in layer space, so whatever the
  parent chain does to that output is unchanged.

## Validation

With After Effects closed, run the [full validation](./align.md#validation-contract)
from the project root on Windows.

```powershell
pwsh.exe -NoProfile -File scripts/validate-composer.ps1 -Align
```

Both debug and release checks call the built `setAnchorPoint` export with
three selected layer fixtures and one unselected layer. They check each pivot,
Position and Undo grouping before the next build can replace the bundle.
Controlled tests cannot establish native behavior. Complete the
[Anchor Point native gate](./anchor-gate.md) separately.
