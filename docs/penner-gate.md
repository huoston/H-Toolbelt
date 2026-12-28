# Penner native gate

Pending manual verification. Use only disposable footage and compositions.
Record the AE version, expression engine, both build IDs, observed values,
expression errors, panel messages and Undo results. Stop at the first failure.

## Short Rotation check

1. Open After Effects normally. In H-Toolbelt's About dialog, match both UI
   and Host to the build ID in the validation receipt.
2. In a disposable 24 fps comp at least five seconds long, make a layer span
   the comp. Enable the Rotation stopwatch **at 1 second**, with 0°. Set
   100° at 3 seconds. Confirm exactly two keys and no key at zero.
3. Apply native Easy Ease to both keys. Record the native keyframe settings.
   Select Rotation by name. In Dynamics → Between keyframes choose Back and
   Out. Click **Apply Penner**. Expect no arrival refusal or expression error.
   At **2.5 s** (frame 60) expect about **106.41365625°**. Allow display
   rounding. Verify the two stored values, times and native eases are intact.
4. Apply Elastic Out and then Bounce Out. Check distinct motion, a single
   Penner stage and no expression error. Changing a selector alone must
   leave the applied result unchanged.
5. Add Cycle Out with count 0. Refresh and check both stages. At **1.5 s**
   and **3.5 s** expect the same Bounce Out value, about **47.265625°**.
6. Choose **Remove Penner**. Refresh and check Loop alone with the original
   Easy Ease base. Focus the timeline and Undo once. Refresh and check that
   Penner returns alongside Loop. Separately apply a different preset and
   Undo once to restore the previous one.

## Broader matrix

Repeat in disposable projects for both JavaScript and Legacy ExtendScript.
Use projects already configured for the intended engine. Keep user work intact.

| Case | Expected observation |
| --- | --- |
| All nine presets on the two-key track without Loop or Dynamics | Compare frame 60 to the table below. Check exactly 0° and 100° at the keys and held values outside. Remove the last stage to recover empty text. |
| Three or more unequal intervals with reversals and repeated values | Each interval starts and ends at its own keys. Constant segments stay constant. Selecting only two keys still affects all intervals. |
| Linear Rotation keys at 3, 4 and 6 s with 0°, 90° and 120° | Add Bounce Medium and Back Out in either order. Compare the additive response at 4 s + 3 frames. Replace and remove each stage separately. Fully eased arrivals should refuse Dynamics alone or combined. Check partial warnings with a stationary first interval. |
| Cycle, Ping-Pong and Offset, In and Out, counts 0 and 1 | Compare interior, boundary and adjacent frames with and without Dynamics. Offset adds only the signed base displacement. Check the same samples after reversing the order of edits. |
| Continue In with Back Out and Continue Out with Back In | Verify a one-sided extrapolation, count omitted, and refusal for a constant endpoint. Check short spans and a slow Penner endpoint. |
| Scalar, 2D, 3D and straight Position, including extra constant Z | Confirm dimensions and unchanged native key data, tangents and eases. Try a Hold interval, a curved path, automatic spatial handles, roving keys, Color and Text separately. Each must be skipped. |
| Canonical v1 and older standalone programs | Use an existing disposable copy or the decoded strings from src/shared/composer-v1.json. Inspect without rewriting. Apply Penner, check v2 and retained settings, remove it and compare original playback. Undo the migration separately. |
| Active and disabled external text, a modified body and an unknown header | Apply and remove each stage. Text and enabled state must stay unchanged. Avoid Clear all expressions. |
| Mixed properties with distinct stages | Apply once. Verify per-property preservation and one Undo for the batch. Switch tools and modes, change selection and refresh without edits. |

### Rotation at 2.5 seconds in degrees

| Family | In | Out | In-Out |
| --- | ---: | ---: | ---: |
| Back | 18.25903125 | 106.41365625 | 109.968184375 |
| Elastic | 8.83883476 | 100.55242717 | 98.80305556 |
| Bounce | 52.734375 | 97.265625 | 88.28125 |

The automated checks use controlled property APIs. Only manual testing can
confirm actual engine evaluation, panel behavior, native data and Undo.
