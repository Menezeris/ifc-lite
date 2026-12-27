<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-420 lock and list of the 360 photos: surgical mutation evidence

The change lets the camera of a linked 360 photo go when the user leaves its place, carries the lock and the cross of the host (`photoCamera.ts`), and lists the 360 photos by storey (`panoramaList.ts`). The list is a new module, so reverting it makes its test fail to load and the revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `away-not-told.patch` | `photoCamera.ts` | the host is not told that the user left the place of the photo |
| `away-stays.patch` | `photoCamera.ts` | a photo turned again by the host does not take the camera back |
| `lock-dropped.patch` | `photoCamera.ts` | the state of the lock is dropped, so the bar shows none |
| `aligned-guessed.patch` | `panoramaList.ts` | any value counts as an aligned photo |
| `bad-place-kept.patch` | `panoramaList.ts` | a place without all three numbers is used |
| `unknown-storey-first.patch` | `panoramaList.ts` | photos without a storey stand first |

`photoAim.ts` (the point in the middle of the view), `AimPhotoCamera.tsx`, `AimPhotoBar.tsx` and `AimPanoramasMenu.tsx` are renderer and UI glue without a unit test; they were driven live from the AIM host.

## Replay

Clean checkout, patches copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/panoramaList.ts \
  --test apps/viewer/src/aim/panoramaList.test.ts \
  --mutation /tmp/d420/bad-place-kept.patch --ci --json
```
