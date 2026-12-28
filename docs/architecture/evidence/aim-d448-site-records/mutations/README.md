<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-448 one list of the records from site, and pins that are off: surgical mutation evidence

One ribbon button lists photos, 360 photos and notes by storey and room (`siteRecordList.ts`), and turning the pins off leaves none behind (`capturePinsStore.ts`, `CapturePinLayer.tsx`). The list is a new module, so reverting it makes its test fail to load and the revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `aligned-guessed.patch` | `siteRecordList.ts` | any value counts as an aligned photo |
| `bad-place-kept.patch` | `siteRecordList.ts` | a place without all three numbers is used |
| `unplaced-first.patch` | `siteRecordList.ts` | records without a place stand first |
| `off-keeps-pin.patch` | `capturePinsStore.ts` | the pin opened last stays when the pins are turned off |
| `last-pin-not-cleared.patch` | `CapturePinLayer.tsx` | the last pin is still drawn in 3D although none is left |

## Replay

Clean checkout, patches copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/capturePinsStore.ts \
  --test apps/viewer/src/aim/siteNotePins.test.tsx \
  --mutation /tmp/d448/off-keeps-pin.patch --ci --json
```
