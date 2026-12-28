<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-458 The chosen model of the panel Digitization: surgical mutation evidence

The changed tests use exports that are new on this branch, so each main decision was checked with a mutation (as in `../../aim-d444-equal-models/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `click-elsewhere-switches-the-model.patch` | `aimModelCheck.ts` | the scene decides again although the person has chosen a model |
| `loading-replaces-the-open-models.patch` | `aimModelCheck.ts` | an approved model is opened alone instead of beside the others |
| `number-is-the-sum-of-all-models.patch` | `AimModelCheckSlot.tsx` | the number on the button counts all models, not the chosen one |
| `ribbon-ignores-the-chosen-model.patch` | `AimAgentDrawing.tsx` | the ribbon over a drawing shows the state of the drawing's package, not of the chosen model |

The test is `aimModelCheck.test.tsx`.
