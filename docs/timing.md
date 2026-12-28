# Motion → Timing

Implemented, awaiting [native acceptance](./timing-gate.md). Timing needs
stable layer IDs (AE 22+). Choose an operation and edit its settings freely.
Only the action button requests a change. Wait for the result before acting
again. Counts refer to layers for Frame-Rate Match and properties for keys.

## Frame-Rate Match

Select whole layers and click **Apply frame rate**. The default is 12 fps.
Positive fractional rates are welcome within the native slider limits.
[Adobe describes Posterize Time](https://helpx.adobe.com/after-effects/desktop/apply-effects-and-animation-presets/list-of-effects/time-effects.html)
as a layer effect. Use video or a precomp with internal motion. The effect
samples the image at its position in the stack. Later effects and layer
transforms can still animate every composition frame. Source interpretation,
comp FPS, audio, timing, keyframes and other effects stay in place.

Timing checks the installed effects and whether the layer accepts the
[first-party match name](https://ae-scripting.docsforadobe.dev/matchnames/effects/firstparty/#time)
`ADBE Posterize Time`. It appends a missing effect or updates one enabled
instance in place. It refuses multiple matches, disabled effects, animated
FPS and expression text, including disabled text. The AE 24.6 project
declarations type generic properties only. The host checks parameter 1
against [the Frame Rate match name](https://github.com/liamjcarlin/Kbar-Snippets/blob/main/LC_15fps_Adjusment_Layer.jsx)
`ADBE Posterize Time-0001`, OneD type, readable bounds and value. It verifies
readback within 1e-7 relative error. A new effect's bounds become available
after insertion. If that check fails, Timing removes only a verified new
match at the end of the original stack and checks the stack again.

## Keyframe operations

Select individual keys on one or more properties across layers. The layer
or property name alone does not request edits.

| Operation | Selection and behavior |
| --- | --- |
| Snap-to-Frame | One or more keys. Nearest multiple of the comp's actual frame duration from internal time zero. Halfway goes later, including −1.5 → −1. Display start timecode has no effect. Stored Bézier handles travel with their keys. Spacing changes can alter the curve. |
| Time Reverse | Two or more consecutive keys. Mirror times around the midpoint of the selection. Values and labels travel with keys. Internal interpolation and ease sides swap. Signed component speeds change sign, spatial path speeds retain their sign. The outer incoming and outgoing sides stay at their original boundaries. Hold on selected keys prevents reversal. |
| Retime % | Two or more consecutive keys. Duration defaults to 100% (unchanged). Elapsed time from the first key is multiplied by the percentage divided by 100, without frame snapping. 200% doubles duration and halves speed. 50% halves duration and doubles speed. Only internal Bézier speeds scale inversely. Influences stay fixed. Crossing an external key is refused. |
| Hold Frames | One or more keys. Hold each value until the next key. Times, endpoint values and incoming interpolation stay in place. The former outgoing ease no longer drives motion. A coupled incoming change fails verification. Layer playback and frame rate stay unchanged. |

Support covers numeric OneD, TwoD and ThreeD with independent temporal
handles. Spatial support covers combined layer Position on 2D layers with
zero tangents, no automatic or continuous flags and constant Z where present
(including [x, y, 0]). Roving keys, Time Remap, markers, paths, text, custom
values, locked layers and unreadable states are refused. Any expression
text protects the property, including disabled and Composer expressions.

Timing reads all keys before planning and checks the selected layer ID,
indexed property path and key state again before writing. Time comparisons
allow one millionth of a frame. Original and final slots must be separated
by more than twice that tolerance for safe restoration. Selected destinations
must stay within ±10,800 seconds. Collision checks use final occupancy,
so a vacated slot is available. Selection and labels (AE 22.6+) are checked
alongside values and interpolation. Linear speeds follow the new spacing.
Reverse and Retime compare native samples at 25%, 50% and 75% of each
selected segment. Motion connecting edited and unedited keys may change.

## Feedback and recovery

A refusal skips the whole property or layer. Other eligible targets can
succeed. Unchanged and preflight-only batches open no Undo group. A failed
write triggers restoration and readback on that target. If the panel warns
of possible partial changes, it has stopped further writes. Use **one Undo**
to reverse the batch. For an unknown bridge outcome, inspect the project
before repeating the edit.

## Local validation contract

With After Effects closed, use Windows PowerShell 7, Node 20+ and Yarn
Classic with the root and telemetry lockfile dependencies already installed.
From the repository root run

```powershell
pwsh.exe -NoProfile -File scripts/validate-timing.ps1
```

The run reads project sources and controlled fixtures, checks the full suite
and three type targets, and replaces dist twice. Both builds must pass
integrity, ES3, generated host, bridge and identity checks. Debug also checks
import bindings. Release stays installed through the existing CEP junction.
Allow about a minute on a development machine with default Vitest workers.
No native project, GPU or browser is needed. Each run creates a new
`LOCAL_DIAGNOSTICS/P25_TIMING_<timestamp>/` with summary.md, manifest.json,
run.log, native-gate.md and publication.json. Validation records local HEAD.
Publication evidence is filled in separately after push and PR creation.
Failures exit nonzero and retain diagnostics. Leave AE closed until a
successful rerun.
