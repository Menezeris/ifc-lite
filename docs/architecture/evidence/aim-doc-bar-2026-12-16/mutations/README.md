# Mutation evidence: PDF document bar, My position, tab actions (16 Dec 2026)

The changed tests import modules and exports that do not exist on `main` (`drawingCut.ts`, `docBarUnderlay.ts`, `docToolbar.ts`, `docTabWidth`), so the revert oracle cannot load them with production reverted (INCONCLUSIVE). Each patch below is written mutant -> fixed (`git diff -R` of the mutated file).

| Patch | Production | Test | What the mutant does |
|---|---|---|---|
| `far-camera-hidden.patch` | `planPosition.ts` | `planPosition.test.ts` | camera far outside the drawing gives no marker again (the "Position does nothing" bug) |
| `cut-height-plan.patch` | `drawingCut.ts` | `drawingCut.test.ts` | cut by drawing at 1.2 m instead of 1 m above the calibrated storey |
| `widths-ignored.patch` | `viewTabsFit.ts` | `viewTabsFit.test.ts` | tab overflow ignores the real tab widths |
| `local-file-placeable.patch` | `docBarUnderlay.ts` | `docBarUnderlay.test.ts` | a local file is offered "Umiestniť do modelu" though it has no AIM document |
| `on-looks-idle.patch` | `docToolbar.ts` | `docToolbar.test.ts` | a switch that is on looks like an idle button |

All five turned their test RED and the restored file GREEN again (see `summary.json`). They were run with plain `tsx --test`: the cloud container that wrote this PR has no WASM build, so `check-test-revert-oracle.mjs` stopped at the `@ifc-lite/diff` WASM import in `vite-module-hooks.mjs` for both the baseline and the mutant. The full CI of the release batch runs the oracle for real.
