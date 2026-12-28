<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-412 labels of a drawing: surgical mutation evidence

The changed tests import functions that are new on this branch, so each main decision was checked with a mutation (as in `../../aim-d411-check-after-first-use/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `host-not-asked.patch` | `docLinks.ts` | a label whose element is in no loaded model does not ask the host |
| `selected-not-framed.patch` | `docLinks.ts` | the labels of the selected element are not framed |
| `view-not-reported.patch` | `docRegion.ts` | a drawing nobody has moved does not report what is in view |
| `beside-too-narrow.patch` | `useAimCenterPanes.ts` | a drawing put beside the 3D keeps a few pixels |

The tests are `docLinksClick.test.tsx` and `docPaneVisible.test.tsx`.
