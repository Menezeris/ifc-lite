<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-455 the photo as a tab beside the 3D view: surgical mutation evidence

The photo looked at has a tab or a tile of its own, ending it on either side ends both, and the model keeps its view. The tests import exports that do not exist on `main`, so reverting a whole module makes them fail to load and the revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `no-way-back-to-what-stood-there.patch` | `viewTabsPlan.ts` | the closed photo does not bring back the views it covered |
| `photo-drops-the-model-beside.patch` | `viewTabsPlan.ts` | the photo pushes the 3D view out where two views stood |
| `closed-tab-keeps-photo.patch` | `viewTabsPhoto.ts` | the photo stays open after its tab is closed |
| `room-gone-ends-photo.patch` | `photoCamera.ts` | a room that leaves the scene closes the photo in the host |
| `details-not-read.patch` | `siteRecordList.ts` | the author, text and element of a record are not read |
| `view-lost-between-layouts.patch` | `cameraKeep.ts` | the view is not handed over between the narrow and the wide layout |

## Reproduce

Clean checkout, patches copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/viewTabsPlan.ts \
  --test apps/viewer/src/aim/viewTabsPlan.test.ts \
  --mutation /tmp/d455/photo-drops-the-model-beside.patch --ci --json
```
