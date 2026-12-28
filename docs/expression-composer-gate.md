# Expression Composer native gate

For Composer v2, start with the [Penner gate](./penner-gate.md). The
following checks cover the original Dynamics and Loop behavior.

## Short gate for the Rotation fix

Open After Effects normally. In About, check that UI and host both match the
validation receipt. Reuse the existing 24 fps Rotation track with all four keys.

| Time | 0 s | 3 s | 4 s | 6 s |
| --- | --- | --- | --- | --- |
| Rotation | 0° | 0° | 90° | 120° |

1. Select Rotation and apply **Bounce Medium**. The stationary first interval
   can trigger a warning about one of three arrivals. The edit should succeed.
2. Add **Cycle Out** with count **0**. Refresh and confirm both stages remain
   enabled without an expression error. The full window is 0–6 seconds.
   Compare Rotation at **4 s + 3 frames** and **10 s + 3 frames**.
   The interior bounce should repeat.
3. Undo once and refresh. Expect Bounce alone. Undo once more and refresh.
   Expect the original Rotation with all four keys.

Record both IDs, the two values, the Undo results and any unexpected message.
Stop here for the short retest.

## Separate three-key fixture for later acceptance

Open After Effects normally. Compare About's UI and host IDs with the validation
receipt. Use a disposable 12-second comp at 24 fps. Give two identical layers
A and B linear Rotation keys at 3, 4 and 6 seconds with values 0°, 90° and 120°.
Extend the layers to both comp ends. Select just the named property each time.
Use **Refresh** to check state after selection changes and Undo.

1. **Dynamics first.** On A apply Bounce Medium, then Cycle Out with count 0.
   Expect both stages and no expression error. Compare 4 seconds plus 3 frames
   with 7 seconds plus 3 frames. The same interior bounce should repeat.
2. **Reverse order.** On B apply the same Loop, then Bounce Medium. Compare
   settings and Rotation with A at both times. Apply Elastic Hard to B and
   confirm Cycle Out remains.
3. **Removal and Undo.** On B remove Dynamics. Expect only Loop. Undo once and
   check both. Remove Loop. Expect only Dynamics. Undo once and check both.
   Remove Loop again, then remove Dynamics. Expect empty text. Undo once to
   restore Dynamics alone.
4. **External text.** On a separate animated property enter `value + 7`.
   Try Apply and Remove in both tools. Expect refusal and identical text.
   Disable the expression and repeat. Check it stays disabled. Avoid Clear all.

Record AE version, expression engine, build IDs, sampled values and the first
unexpected message, if any.

### Broader acceptance on the three-key fixture

- On A keep Bounce Medium and change only Loop. Check Ping-Pong Out at
  7 seconds plus 21 frames against 4 seconds plus 3 frames. For Offset Out,
  compare 7 seconds plus 3 frames with 4 seconds plus 3 frames plus 120°.
- For Cycle In compare 1 second plus 3 frames with 4 seconds plus 3 frames.
  Repeat with count 1 to check the first interval. Compare Out with count 1
  against the last interval. Inspect endpoints and the frames on either side.
- For Continue Out confirm forward motion past 6 seconds with a decaying
  response. Continue In should extrapolate before 3 seconds. Check that an
  eased endpoint is refused and the count is absent.
- Repeat with Loop alone against native calls, 2D Position with constant Z,
  3D Position, mixed selections and both expression engines. Check one Undo per
  edit. Test a canonical older expression and one with a changed body separately.
  Only the exact original should migrate.
