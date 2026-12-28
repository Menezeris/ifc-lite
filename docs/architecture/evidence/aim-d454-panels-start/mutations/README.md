<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-454 side panels closed at the start: surgical mutation evidence

The module is new, so reverting it makes its test fail to load and the revert oracle reports INCONCLUSIVE. Each decision was checked with a surgical mutation instead, written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Mutation in `aimPanelsStart.ts` |
|---|---|
| `hierarchy-starts-open.patch` | the Hierarchy starts open until the person closes it |
| `narrow-frame-is-a-choice.patch` | the closing of the sheet in a narrow frame is remembered as the choice of the person |
| `column-closed-every-time.patch` | the right column is closed at every start, not only the first one |

## Replay

Clean checkout, patches copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/aimPanelsStart.ts \
  --test apps/viewer/src/aim/aimPanelsStart.test.ts \
  --mutation /tmp/d454/hierarchy-starts-open.patch --ci --json
```
