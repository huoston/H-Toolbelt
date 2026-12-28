# Timing · short native gate

Expected checks only. Open AE normally with a disposable project. Use
Motion → Timing and linear scalar keys unless specified. Select the keys
themselves. Changing options or opening help should leave the project alone.

**A · Build** — Open Motion → Easing, click Refresh and expand Selection
diagnostics. UI and Host should both match the ID in summary.md. Return
to Timing for B–G.

**B · Frame-Rate Match** — Use two video layers or precomps with internal
animation and no Posterize Time. Keep an unrelated effect. Apply 12 fps
to both and inspect one enabled Posterize Time per layer at 12. Apply 8.
Expect one instance each at 8, the same comp FPS and other effects in
the same order. One Undo returns both to 12.

**C · Snap-to-Frame** — In a 24 fps comp select keys at 10.2 and 12.8
frame units from internal zero. Leave a sentinel at frame 20. Expect
frames 10 and 13 with the sentinel unchanged. Undo once. Add an unselected
key at 13 and reselect just the two original keys. Expect a collision
refusal with all four keys untouched.

**D · Time Reverse** — Select 1 s = 0, 2 s = 40, 4 s = 100. Expect
1 s = 100, 3 s = 40, 4 s = 0. Undo once and check the original times,
values, selection, labels and interpolation.

**E · Retime %** — Select 1, 2 and 3 s. Leave a sentinel at 6 s.
Apply 200%. Expect the same values at 1, 3 and 5 s, with the sentinel
unchanged. Undo once to restore the original keys.

**F · Hold Frames** — On a separate property with 1 s = 0 and 2 s = 100,
select only the first key. Expect outgoing Hold, 0 at 1.5 s and unchanged
times and endpoint values. Undo once.

**G · Batch and refusal** — On two eligible properties and a third with
disabled expression text, select the first of two linear keys. Apply Hold
once. Expect two applied, one skipped with the expression reason, and no
change on the third. One Undo restores both eligible properties.

Return the AE version, matching IDs, A–G pass/fail and any unexpected panel
message, actual values or Undo behavior. Stop at a partial-change warning
and use one Undo before continuing.
