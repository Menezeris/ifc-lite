<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-424 visible watch: surgical mutation evidence

`apps/viewer/src/aim/visibleWatch.ts` tells the host which elements are visible in 3D while it follows. The test (`visibleWatch.test.ts`) imports the new module, so reverting it to the base makes the test fail to load and the CI revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead.

Each patch is written mutant→fixed (the orientation of `git diff base...head`); the oracle reverse-applies it. Every run ended `OBSERVED` (exit 0) with restoration verified, against base `claude/project-thread-htxp5h`. The records are in `summary.json`.

| Patch | Mutation |
|---|---|
| `answers-while-streaming.patch` | an answer goes out while the geometry still streams in |
| `answers-without-a-change.patch` | every change of the store sends the list again |
| `own-isolation-dropped.patch` | the note that the isolation is the host's own is lost, so its table would narrow itself |
| `storey-named-as-whole.patch` | the storey and the building count as wholes of a visible element |
| `watch-never-ends.patch` | `active: false` does not end the watch |
| `wholes-not-named.patch` | a curtain wall or a stair is not named when only its parts have a body |

`visibleWatchBridge.ts` is store glue, loads on the first `VISIBLE_WATCH` and was verified live in the platform with an architecture of 2,643 visible elements: a storey alone, the whole model again, an isolation made by the host.

## Replay

Copy the patches outside the tree, then for each:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/visibleWatch.ts \
  --test apps/viewer/src/aim/visibleWatch.test.ts \
  --mutation /tmp/d424-mut/wholes-not-named.patch --ci --json
```
