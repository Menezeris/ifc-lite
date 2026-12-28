<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-421 lock and list of the 360 photos: surgical mutation evidence

The change lets the camera of a linked 360 photo go when the user leaves its place, carries the lock and the cross of the host (`photoCamera.ts`). Its list of the 360 photos was replaced by the list of all records (`../../aim-d448-site-records`). Each main decision was checked with a surgical mutation instead. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `away-not-told.patch` | `photoCamera.ts` | the host is not told that the user left the place of the photo |
| `away-stays.patch` | `photoCamera.ts` | a photo turned again by the host does not take the camera back |
| `lock-dropped.patch` | `photoCamera.ts` | the state of the lock is dropped, so the bar shows none |

`photoAim.ts` (the point in the middle of the view), `AimPhotoCamera.tsx` and `AimPhotoBar.tsx` are renderer and UI glue without a unit test; they were driven live from the AIM host.

## Replay

Clean checkout, patches copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/photoCamera.ts \
  --test apps/viewer/src/aim/photoCamera.test.ts \
  --mutation /tmp/d421/away-stays.patch --ci --json
```
