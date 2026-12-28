<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-452 quick look at a photo and the way to the next one: surgical mutation evidence

A photo opens over the 3D view where it was clicked, and its bar leads to other dates of the place and to other places. Most of it is new modules, so reverting them makes the tests fail to load and the revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `older-counts-as-place.patch` | `photoSteps.ts` | the next place opens with its oldest photo instead of the newest |
| `plain-photo-linked.patch` | `photoSteps.ts` | the bar of a linked 360 photo leads also to plain photos, which cannot turn with the model |
| `late-answer-kept.patch` | `photoLook.ts` | a picture asked earlier replaces the one asked last |
| `canvas-lost-in-page.patch` | `photoSphere.ts` | the graphics context is thrown away while its canvas is still in the page |
| `no-look-without-model.patch` | `AimPhotoLookSlot.tsx` | a photo clicked while no model is open shows nothing |
| `old-host-gets-nothing.patch` | `capturePinsStore.ts` | a host that hands over no pictures is not asked to open the record |

## Replay

Clean checkout, patches copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/photoLook.ts \
  --test apps/viewer/src/aim/photoLook.test.tsx \
  --mutation /tmp/d452/late-answer-kept.patch --ci --json
```
