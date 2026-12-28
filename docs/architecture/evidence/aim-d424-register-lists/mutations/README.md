<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-424 lists for the register: surgical mutation evidence

`apps/viewer/src/aim/aimRegisterList.ts` writes the lists of the viewer, with the groups, model tags and zones they name, for the Database part of the host's register. The test (`aimRegisterList.test.ts`) imports a function the base does not have, so reverting the file makes the test fail to load and the CI revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead.

Each patch is written mutant to fixed (the orientation of `git diff base...head`); the oracle reverse-applies it. Every run ended `OBSERVED` (exit 0) with restoration verified, against base `claude/project-thread-htxp5h`. The records are in `summary.json`.

| Patch | Mutation |
|---|---|
| `disabled-rules-sent.patch` | a rule of a Lens that is switched off or unreadable becomes a group |
| `everything-of-the-browser-sent.patch` | one list brings every group, tag and zone of the browser |
| `missing-element-ignored.patch` | an element of a model that is not loaded is left out without a word |
| `needs-of-a-group-forgotten.patch` | what a group reads (another group, a tag) does not come with it |
| `offset-dropped.patch` | zones stay in the shifted frame of the scene |
| `unreadable-conditions-not-told.patch` | conditions the viewer could not read are not counted |
| `zones-left-in-the-render-frame.patch` | zones keep the axes of the viewer (Y up) |

Verified live in the platform: a list of 209 walls grouped by two zones gives the same counts in the viewer and in the register.

## Replay

Copy the patches outside the tree, then for each:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/aimRegisterList.ts \
  --test apps/viewer/src/aim/aimRegisterList.test.ts \
  --mutation /tmp/mut2/offset-dropped.patch --ci --json
```
