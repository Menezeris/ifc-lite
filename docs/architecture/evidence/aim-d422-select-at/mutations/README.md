<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-422: SELECT by place on the screen

`SELECT { at: { place, types, nth } }` picks the lowest, highest, leftmost, rightmost or most central element that is really seen. The tests import modules that do not exist on the base, so a plain revert is inconclusive; these surgical mutations show that they observe the behaviour.

Each patch is written mutant to fixed (`git diff -R` of the mutated file). Every run ended `OBSERVED` (exit 0) with restoration verified, against base `claude/project-thread-htxp5h` (`9e7d9292`). The records are in `summary.json`.

| Patch | Module | Mutation |
|---|---|---|
| `bottom-is-top.patch` | `selectAtPlan.ts` | the bottom of the screen is taken from the top |
| `any-class.patch` | `selectAtPlan.ts` | the asked IFC class is ignored |
| `nth-ignored.patch` | `selectAt.ts` | the second from the edge is the first one |
| `camera-moves.patch` | `visibility-commands.ts` | the camera flies to the element, so the next "the one beside it" has another view |
| `at-with-guid.patch` | `bridge-protocol.ts` | a message with both `at` and `guid` is accepted |
| `selected-not-named.patch` | `selectionSummary.ts` | the state after the command does not say which element was selected |

```bash
node scripts/check-test-revert-oracle.mjs --base <base> \
  --only apps/viewer/src/aim/selectAtPlan.ts --test apps/viewer/src/aim/selectAtPlan.test.ts \
  --mutation /tmp/mut/bottom-is-top.patch --ci --json
```
