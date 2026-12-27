<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-371 camera of a linked 360 photo: surgical mutation evidence

The change adds `photoCamera.ts` (messages, pose, camera target) and `photoLandmarks.ts` (the outline of a room and its openings) to `apps/viewer/src/aim/`. Both are new, so reverting them makes `photoCamera.test.ts` fail to load and the CI revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `drag-pitch-flipped.patch` | `photoCamera.ts` | dragging down looks the wrong way |
| `heading-mirrored.patch` | `photoCamera.ts` | the camera turns against the heading of the photo |
| `pitch-unlimited.patch` | `photoCamera.ts` | the view may go straight up or down, where it has no heading |
| `guid-unchecked.patch` | `photoCamera.ts` | any text of the host is taken for a GlobalId |
| `mesh-origin-dropped.patch` | `photoLandmarks.ts` | the local frame of a mesh is ignored, so the room lands elsewhere |
| `straight-points-kept.patch` | `photoLandmarks.ts` | points on a straight wall count as corners |
| `openings-of-other-rooms.patch` | `photoLandmarks.ts` | doors and windows of other rooms are offered |
| `stand-in-wall.patch` | `photoLandmarks.ts` | a photo without a place in an L-shaped room does not stand in its widest part |
| `scale-ignored.patch` | `photoCamera.ts` | the model keeps the photo's field of view on a canvas of another height, so it looks bigger |
| `photo-height-dropped.patch` | `photoCamera.ts` | the height the host sends is dropped |
| `end-not-told.patch` | `photoCamera.ts` | the host is not told that the user ended the photo |
| `end-keeps-view.patch` | `photoCamera.ts` | the view stays linked after the user ended it |
| `label-dropped.patch` | `photoCamera.ts` | the name of the photo is dropped |
| `storey-above.patch` | `photoUnderlay.ts` | the plan of the storey above the photo is offered |
| `sections-offered.patch` | `photoUnderlay.ts` | sections and drawings without a place are offered as floor plans |
| `storey-by-id.patch` | `photoUnderlay.ts` | a plan calibrated on the same floor of another model is not found |

`AimPhotoCamera.tsx` and the wiring in `AimBridge.tsx` are renderer glue without a unit test; they were driven live from the AIM host (photo to model, model to photo, viewer in its own window).

## Replay

Clean checkout, patches copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/photoCamera.ts \
  --test apps/viewer/src/aim/photoCamera.test.ts \
  --mutation /tmp/d371-mut/heading-mirrored.patch --ci --json
```
