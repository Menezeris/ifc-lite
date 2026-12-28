<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-434 linked windows of the platform: surgical mutation evidence

The viewer is one of several linked windows of the platform. `linkedWindows.test.tsx` imports a module the base does not have (`aimUnsavedEdits.ts`), so reverting it makes the test fail to load and the CI revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead.

Each patch is written mutant to fixed (the orientation of `git diff base...head`); the oracle reverse-applies it. Every run ended `OBSERVED` (exit 0) with restoration verified, against base `claude/project-thread-htxp5h`. The records are in `summary.json`.

| Patch | Mutation |
|---|---|
| `said-only-once.patch` | the host hears about unsaved edits only at the start |
| `always-without-edits.patch` | the host always hears that there are no unsaved edits |
| `link-shown-unannounced.patch` | "In the register" shows although the host has no register |
| `link-opens-files.patch` | "In the register" asks for the files instead of the row |
| `camera-moves.patch` | the selection of another window moves the camera and opens the panel |
| `old-selection-stays.patch` | an element of a model that is not loaded here leaves the old selection |

Verified live in the platform with two windows: a row clicked in one selects the element in the other, and back.

## Replay

Copy the patches outside the tree, then for each (the files are in `summary.json`):

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/aimUnsavedEdits.ts \
  --test apps/viewer/src/aim/linkedWindows.test.tsx \
  --mutation /tmp/mut/said-only-once.patch --ci --json
```
