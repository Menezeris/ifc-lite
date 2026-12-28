<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-411 check of the agent's model after its first use: surgical mutation evidence

The changed tests import modules and components that are new on this branch, so each main decision was checked with a mutation (as in `../../aim-d405-model-check/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `many-as-one.patch` | `AimCheckRemark.tsx` | a remark on several selected elements is written on the first one only |
| `wrong-hint.patch` | `AimCheckCorrection.tsx` | an unclear answer is not called unclear in the dialog |
| `layer-not-lent.patch` | `provisions.ts` | one shown provision leaves the layer on |
| `layer-stays-off.patch` | `provisions.ts` | the button does not switch the layer on |

The test of `provisions.ts` is `provisions.test.ts`, of the others `aimModelCheck.test.tsx`.
