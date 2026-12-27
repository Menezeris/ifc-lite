<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-404 Quick record and the exact place of a record: surgical mutation evidence

The change adds functions to `siteNoteBridge.ts` (the click that gives the place), `siteNotePlace.ts` (the messages about it) and `aimHostActions.ts` (the button of the Quick record) in `apps/viewer/src/aim/`. The tests import them, so reverting the files makes the tests fail to load and the CI revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `click-selects-too.patch` | `siteNoteBridge.ts` | the click that gives the place also changes the selection |
| `drag-gives-place.patch` | `siteNoteBridge.ts` | turning the camera ends with a place |
| `hidden-room-hit.patch` | `siteNoteBridge.ts` | the place is taken from a hidden room in front of the wall |
| `touch-left-open.patch` | `siteNoteBridge.ts` | the touch controls never learn that the finger went up |
| `pick-without-host.patch` | `siteNotePlace.ts` | picking starts although no host waits for the place |
| `cancel-always-told.patch` | `siteNotePlace.ts` | the host is told of a cancel although nothing was being picked |
| `record-without-announcement.patch` | `aimHostActions.ts` | the Quick record is asked for although the host does not know the action |

The ribbon button, the button of the Records tab and the banner were checked live in the viewer embedded in its host with the FZK house, on a desktop.

## Replay

Clean checkout, patches copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/siteNoteBridge.ts \
  --test apps/viewer/src/aim/siteNoteBridge.test.ts \
  --mutation /tmp/d404-mut/click-selects-too.patch --ci --json
```
