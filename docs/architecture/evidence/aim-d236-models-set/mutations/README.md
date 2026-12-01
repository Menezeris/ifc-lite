<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-236 MODELS_SET: surgical mutation evidence

The change adds incremental model loading to the AIM viewer bridge (`MODELS_SET {urls}`) and the Models ribbon group (`HOST_ACTION`). The new modules are `modelsSetPlan.ts` (the pure diff), `modelsSet.ts` (the runner and the message check) and `aimHostActions.ts` (the host action channel). Their tests (`modelsSetPlan.test.ts`, `modelsSet.test.ts`, `aimHostActions.test.ts`) import exports that do not exist on `main`, so reverting production makes them fail to load and the CI revert oracle (`Changed tests observe production`) reports INCONCLUSIVE. Each main decision of the three modules was instead checked with a surgical mutation.

Each patch is written mutant to fixed (the orientation of `git diff base...head`); the oracle reverse-applies it. Every run ended `OBSERVED` (exit 0) with restoration verified, against base `origin/main`. The full records are in `summary.json`.

| Patch | Module | Mutation | Test that went red |
|---|---|---|---|
| `dedupe-no-trim.patch` | `modelsSetPlan.ts` | URLs are not trimmed, so a padded duplicate counts twice | `modelsSetPlan.test.ts` |
| `plan-ignores-removed.patch` | `modelsSetPlan.ts` | models missing from the host list are never unloaded | `modelsSetPlan.test.ts` |
| `plan-readds-loaded.patch` | `modelsSetPlan.ts` | already loaded URLs are added again | `modelsSetPlan.test.ts` |
| `queue-keeps-oldest.patch` | `modelsSet.ts` | a list queued during a change does not replace the older queued one | `modelsSet.test.ts` |
| `refused-url-continues.patch` | `modelsSet.ts` | a refused URL no longer drops the whole change | `modelsSet.test.ts` |
| `failed-download-continues.patch` | `modelsSet.ts` | a failed download no longer drops the change before models are removed | `modelsSet.test.ts` |
| `url-not-remembered.patch` | `modelsSet.ts` | a loaded model's URL is not remembered, so the next list reloads it | `modelsSet.test.ts` |
| `list-cap-dropped.patch` | `modelsSet.ts` | the 16 URL cap of the message check is gone | `modelsSet.test.ts` |
| `host-action-unannounced.patch` | `aimHostActions.ts` | a click sends an action the host did not announce | `aimHostActions.test.ts` |
| `host-actions-unknown-kept.patch` | `aimHostActions.ts` | unknown actions from a newer host are kept | `aimHostActions.test.ts` |
| `host-actions-kept-after-disconnect.patch` | `aimHostActions.ts` | the announced actions survive a bridge disconnect | `aimHostActions.test.ts` |

`modelsSetBridge.ts`, `AimBridge.tsx`, `AimBridgeMount.tsx`, `AimModelsRibbonGroup.tsx` and `DocumentsRibbonTab.tsx` are store, renderer and React glue with no unit test; they are checked live in an embedded viewer (see the pull request).

## Replay

Use a clean checkout of the branch with dependencies installed and the workspace packages built. Copy the patches outside the tree, because the oracle refuses a dirty tree. Then run, for example:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/modelsSetPlan.ts \
  --test apps/viewer/src/aim/modelsSetPlan.test.ts \
  --mutation /tmp/d236-mut/plan-ignores-removed.patch --ci --json
```

The other modules use `--only` with their own file and the test next to it.
