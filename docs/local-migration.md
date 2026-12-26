# Local development and CEP installation

Dr. Huoston Rodrigues · December 26, 2026

Development moved from the synced drive to a permanent checkout on C:.
The verified full-history bundle placed `8df7895` and `c30d4f2` directly
after `38f9e77` on `fix/position-easing`. Keep recovery archives, diagnostic
logs and personal references outside version control.

## Build and installation

In vite-cep-plugin 2.2.3, the bundle hook creates a link and can remove
a link pointing to a different checkout. Any setting other than `global`
selects the local extensions folder. The Vite configuration replaces that
hook, using the same manifest and debug templates with the panel defaults.
The explicit `yarn symlink` and `yarn delsymlink` actions remain separate.

Build with After Effects closed if a link already points to the output.
Check the existing CEP entry before installing. A development junction
should point to the permanent checkout's `dist/cep`. Verify the manifest
and the panel assets through the junction. Leave other installations alone.

## Validation

The local run passed 474 tests including 98 easing tests, host and UI type
checks, debug bundle smoke, distribution checks and ES3 checks. The runner
blocked esbuild process creation. Validation used Vitest and Vite through
their APIs with TypeScript, Rollup, Sass and Babel targeting Chrome 74.
The CEP entry stayed absent throughout both builds. The installed minified
build matched the verified output through the junction.

A simulated missing `keyOutTemporalEase(2)` produced a K2 outgoing diagnostic
and no setter calls. This does not establish the cause of the original
After Effects error. Native verification requires a combined 2D layer
Position with three straight keys. Select K1 and K2, refresh, then apply
Each segment with Quad In-Out. Only K1 output and K2 input should change.
Check the exterior sides, all of K3, timing, values, path and one Undo.
