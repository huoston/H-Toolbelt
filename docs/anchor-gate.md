# Anchor Point native gate

Use a disposable composition. Record the After Effects version, build ID,
panel message and Undo result for any discrepancy.

1. Open After Effects normally. In About, confirm UI and Host both match the
   build ID in the validation receipt.
2. Select three whole layer rows of different sizes in the timeline. Include
   a rotated and scaled static layer. Leave a fourth layer unselected and
   avoid selecting groups under Contents.
3. Click **Bottom center** once. All three eligible layers should immediately
   use the bottom center of their own bounds without confirmation. Check that
   static artwork stays in place and the fourth layer remains unchanged.
4. Focus the timeline and Undo once. All three layers should return together.
5. Select an eligible layer with animated Position. Apply a different point.
   Compare key count, times, relative path shape and eases. Undo once.
6. Select an eligible layer and an unsupported target such as a camera.
   Check the applied and skipped counts, refusal reason and unchanged camera.
