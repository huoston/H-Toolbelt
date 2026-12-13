# Adding a tool

1. Define typed inputs, output and deterministic calculations in `src/shared`.
   Cover normal cases, boundaries, invalid reads and invariants in a sibling
   `.test.ts`. Run `yarn test`.
2. Add the AE adapter under `src/jsx/aeft`. Use ES3 built-ins, snapshot the
   selection, check scope and support, then plan before writing. Use a single
   undo group with cleanup in finally. Verify writes, recover attempted changes
   and report incomplete recovery. Test with controlled objects in `src`.
3. Export the operation through `src/jsx/aeft/aeft.ts`. The Scripts type flows
   to evalTS. Import types separately and keep verbatimModuleSyntax enabled.
4. Create a Svelte panel in `src/js/main/tools` with an active boolean prop.
   Keep state local. Put scrollable settings in .controls and use ActionBar
   for explicit actions and accessible results. Wrap edits in toolResult,
   lock while pending and never retry automatically. Pause reads when hidden.
5. Add help and a unique entry in `src/js/main/registry.ts` with group, name,
   component and icon. Both navigators use this list. Check focus, tab return,
   narrow panels, high contrast and short windows.
6. Add a distinguishing runtime token in `scripts/smoke-bundle.mjs`. Verify
   `yarn typecheck`, `yarn smoke` on a fresh debug bundle, browser behavior,
   then `yarn build`, `node scripts/check-dist.mjs` and `yarn check:es3`.
   Each build replaces dist. Check the development link and close AE first.
7. Add a guide, support limits, changelog entry and a native test with expected
   undo behavior. Keep native results separate from simulations.
