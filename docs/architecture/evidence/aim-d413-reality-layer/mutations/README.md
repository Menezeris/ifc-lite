<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-413 layer Reality: surgical mutation evidence

The changed tests import modules that are new on this branch, so each main decision was checked with a mutation (as in `../../aim-d412-drawing-labels/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `layer-twice.patch` | `realityDraw.ts` | a page gets a second layer when another layer over it carries its number |
| `empty-mark-saved.patch` | `realityLayer.ts` | an arrow without words or a dimension without its size is saved |
| `list-stays-folded.patch` | `realityLayer.ts` | the list stays folded when no model is loaded |
| `marks-not-in-correction.patch` | `aimModelCheck.ts` | the marks are not among the requested changes of a correction |

The tests are `realityLayer.test.tsx` and `aimModelCheck.test.tsx`.
