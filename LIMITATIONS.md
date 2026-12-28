# Known limitations

What H-Toolbelt deliberately will not do, and why. Most entries here are design
decisions rather than missing features: the tools rewrite properties that already
hold your work, so where the math cannot provably cover a case they refuse and
say so instead of applying something approximate.

A refusal message is not an error. It names the layer or property and, for Anchor
Point, its `matchName`, so you can see exactly what was skipped and why. Layer alignment can process the remaining layers. Group alignment
requires a valid plan for the entire selection.

Per-tool usage details are in [docs/](./docs/README.md).

## Project-wide

- **The `.zxp` is self-signed.** It carries a certificate generated for this
  project, not one from a commercial authority, so ZXP installers may warn that
  the publisher cannot be verified. The signature proves the package has not been
  altered since it was built — not who built it. A producer certificate is on the
  [roadmap](./ROADMAP.md) under *considering*.
- **After Effects 18.4 (2021) or later.** The panel targets AEFT `[18.4,99.9]`
  because it needs the CEP 11 runtime (Chromium 88), which After Effects gained in
  18.4. Older versions refuse the install.
- **After Effects only.** There is no Premiere, Photoshop or Illustrator build, and
  the tools are built around After Effects' layer and property model.
- **CEP, not UXP.** H-Toolbelt is a CEP extension. Adobe's newer extensibility
  platform is UXP, and CEP is expected to be retired eventually. Nothing breaks
  today, but a migration will be needed at some point; it is tracked on the
  roadmap under *considering*.
- **Offline panel.** This version has no telemetry sender, update check or
  license server. The repository contains a separate telemetry contract and
  Worker. Their presence does not establish deployment or data collection.
- **Pending edits.** If After Effects has not replied after five seconds, the
  tool stays busy. Check the project before repeating an edit with an unknown
  outcome. A write error can require Undo even after attempted recovery.
- **Undo.** Every tool wraps its work in a single undo group, so one `Ctrl+Z` /
  `Cmd+Z` reverses a whole operation regardless of how many layers it touched.

## Easings

- Scalar and combined 2D Position only. Position requires zero spatial
  tangents on the affected sides. Nonzero handles are conservatively refused.
- Each segment needs adjacent indices. Pass through requires three or more
  in one run and can change the reference shape. Expect a stop at a corner,
  pause or reversal. HOLD boundaries exclude the run.
- Roving, linked or automatic temporal handles, expressions, invalid reads and
  locked layers can exclude a property. Multiple runs have no combined graph.
- A selection change requires review. Recovery is best effort. Verify native
  temporal readback and one-step Undo in AE.

## Align & Distribute

- Use unparented 2D layers with combined Position. Layer alignment skips
  enabled Position expressions, cameras, lights and unusable source bounds.
- [Group alignment](./docs/align.md#shape-groups) requires AE 22+ and whole
  top-level groups in one unlocked shape layer with auto-orientation off.
  Each needs one static sharp rectangle, ellipse, sharp integer polygon or
  star, or closed Bézier path. Geometry and group transforms must be free
  of expressions and keyframes. Paint can animate. Use zero skew and
  nonsingular transforms.
- Path bounds exclude stroke and effect extents. Mixed selections, nesting,
  compound paths and filters in selected or root Contents refuse the batch.
  Distribution uses centers. Key-layer targets and equal edge gaps are unavailable.
  [Native acceptance](./docs/align-gate.md) is pending.

## Anchor Point

Animated layers are handled, not refused — one grid covers every case. What the
tool preserves depends on the layer, and it is worth knowing which:

- **A static layer does not move at all.** The compensating position write is
  exact.
- **An animated layer keeps its motion path**, not its pixels. The whole position
  track shifts by one vector, evaluated at the current time, so the path keeps
  its shape, its keyframe count and its eases, and there is no jump at the frame
  you are looking at when you click. A layer with animated rotation or scale then
  **turns about the new anchor**, so other frames render differently — that is
  what moving a pivot means, and it is the reason you moved it.

Refuses, with a reason naming the layer and its `matchName`:

- **An expression on position** — it would override every write, so the tool
  would report success while nothing moved on screen.
- **A keyframed anchor** — the layer-space origin is itself moving, so there is
  no single anchor to retarget. A different problem, not a missing feature.
- **Separated position dimensions** — X and Y become distinct properties that a
  combined write cannot reach.
- **3D layers with X/Y rotation or orientation** — the compensation covers 2-D
  transforms and Z rotation. Z-only rotation works. Full 3D is on the roadmap
  under *considering*.
- **Cameras and lights** — no source rectangle exists to anchor to.
- **Zero-size layers** — an empty shape layer, or text with no glyphs at the
  current frame.

Shape group mode additionally requires:

- **Exactly one top-level group in the layer.** After Effects exposes no
  per-group bounding box; a group's box can only be derived when the layer's own
  rectangle provably describes that group alone.
- **No rotation on the group transform** — un-rotating the layer's axis-aligned
  rectangle yields a box larger than the real content, which would place the
  anchor wrongly.
- **No animation and no zero scale on the group transform.** A keyframed group
  transform has no single value to compensate, and a zero scale cannot be inverted.

Behavior worth knowing:

- **Text bounding boxes are per-frame.** The box covers the glyphs actually drawn
  at the current time, so with animated Source Text or text animators the
  resulting anchor is the one for that frame. Park the playhead where you want it
  before applying.

## Layer Sequencer

- **Moves `startTime`, never `inPoint`.** Layers slide whole and keyframes travel
  with them. Trimming via `inPoint` would look correct in the timeline while
  silently cutting the head off your animation.
- **Order is never click order.** After Effects does not preserve selection
  order, so the cascade is derived from an explicit criterion — timeline,
  reverse, in-point, or a seeded shuffle — instead of something that would change
  between runs on the same selection.
- **Locked layers are skipped**, and are removed *before* the order is resolved,
  so a layer that cannot be written never becomes the anchor everything else
  staggers against. If fewer than two writable layers remain, nothing is applied.
- **The first layer in the resolved order does not move.** Which layer that is
  depends on the chosen order.
- **No sequencing by marker or audio track.** Not implemented.

## Penner

- [Penner](./docs/penner.md) covers every adjacent pair. It requires two
  keys and uses one fixed preset per property. There is no selected-interval
  targeting or velocity matching across joins.
- Hold, roving keys, curved or automatic spatial paths, changing extra Z on
  2D layers and unreadable geometry are refused. Spatial support is limited
  to straight layer Position. AE may limit overshoot on bounded properties.

## Dynamics

- **Requires 2+ keyframes.** Both effects scale the velocity going into a
  keyframe; with nothing to measure the expression would evaluate to a no-op that
  looks like the tool silently failed.
- **Eased arrivals are refused.** The overshoot is scaled by the speed going into
  each keyframe, and after Easy Ease or any Out or In-Out curve almost none is left.
  A property with every arrival eased is skipped with a message; one with only some
  eased gets the effect and a warning saying how many will not bounce.
- **Short segments still bounce weakly.** A very short eased segment (for Easy Ease,
  under about 9 frames) keeps a little speed, so it is not refused.
- **[Expression Composer](./docs/expression-composer.md)** manages up to one
  Penner, one Dynamics and one Loop stage per numeric property. Dynamics
  uses the original incoming velocity even with Penner. Native acceptance
  is pending. Arbitrary expression chaining is unsupported.
- Reapply a preset to retune it. Manual edits, unknown versions and ambiguous
  legacy sources are refused. External text stays intact even when disabled.
  **Clear all expressions** deliberately deletes external expressions too.
- A failed write or sample triggers best-effort rollback. Follow any Undo
  warning immediately. Passing samples cannot guarantee playback at every time.

## Loops

- **Continue checks the active base.** Without Penner it keeps the speed of the last keyframe
  (Out) or the first (In), and an eased one has almost none, so the expression would
  apply and nothing would move. A very short eased segment (for Easy Ease, under
  about 9 frames) still measures some speed and is not refused.
- Loop alone uses native calls. With Penner or Dynamics, Continue estimates a one-sided
  slope inside the segment. It can differ from native extrapolation on curves.
  The endpoint segment must exceed 0.2 frames for the guard samples to fit.
- Repetition can jump at window boundaries and excludes the final tail.
  Use a moving interior key to see Dynamics repeat. Extend the layer beyond
  the animation. See [Loop semantics](./docs/expression-composer.md#time-and-motion).

## Shape Layer Magic

**Hidden from the panel in this version.** The code and its documentation stay in
the repository, and the tool returns when the Shapes tab has more to offer.

The v1 tool is **cleanup only** — it deletes, and never restructures. Full detail
in [docs/shape-layer-magic.md](./docs/shape-layer-magic.md).

- **No flatten, and it is not a scheduling gap.** Collapsing identity-transform
  wrapper groups is impossible to do safely from ExtendScript: `parentProperty` is
  read-only and no API call moves a property group to a new parent, so flattening
  would mean rebuilding the contents — which cannot carry gradient ramps (not
  readable or writable from ExtendScript), keyframes or expressions across.
  Separately, an identity transform does not make a group a no-op: a group scopes
  its fills and its Trim/Merge/Offset/Repeater operators, so hoisting its children
  into a parent that holds other paths changes what those operators affect. The
  appearance would change, which the tool must never do.
- **No merging of several shape layers into one.** Needs the same rebaking, plus
  transform reconciliation between layers.
- **The artboard match is deliberately narrow.** A top-level group qualifies only
  with an identity transform, exactly one drawable item which is a rectangle,
  Size matching the comp frame and Position `[0,0]` within 1 px, no keyframes or
  expression on either, and nothing else but fills and strokes. No match means
  nothing is removed — a cleanup tool that guesses is worse than one that misses.
- **Only top-level groups are examined for the artboard.** Illustrator puts the
  backdrop at the root; a comp-sized rectangle nested deeper is more likely to be
  deliberate artwork. A bare rectangle not wrapped in a group is also skipped,
  since only the group carries the transform that makes the size test meaningful.
- **Empty is defined by exclusion.** A group counts as empty only when its
  contents are exclusively other empty groups. Anything else — path, paint,
  operator, or a match name this build does not recognize — makes it non-empty.
  That errs toward leaving debris behind rather than deleting artwork.
- **A group After Effects refuses to delete is left in place** and not counted, so
  the number reported is what happened rather than what was attempted.

## Reporting something not listed here

If a tool refuses in a way you believe is wrong, please
[open an issue](https://github.com/huoston/H-Toolbelt/issues) and include **the exact message the panel showed**.
The messages are written to be diagnostic — for Anchor Point they include the
layer's `matchName`, which usually identifies the cause immediately.
