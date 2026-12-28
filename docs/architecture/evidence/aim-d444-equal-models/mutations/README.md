<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-444 Equal models and the AIM ribbon: surgical mutation evidence

The changed tests use exports that are new on this branch, so each main decision was checked with a mutation (as in `../../aim-d405-model-check/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `hand-tools-over-agents-drawing.patch` | `aimDigitize.ts` | a drawing of a package the agent builds switches the tools by hand on |
| `provisions-stay-from-last-visit.patch` | `provisions.ts` | the provisions for voids stay on from an earlier visit |
| `eye-does-not-show-provision.patch` | `provisions.ts` | the eye of a provision in the model tree does not switch its class on |
| `row-does-not-say-hidden.patch` | `provisions.ts` | a row of a hidden provision looks visible |
| `way-to-reality-without-the-layer.patch` | `AimModelCheckCards.tsx` | the button opens the drawing without the layer Reality |

The tests are `aimDigitize.test.ts`, `provisions.test.ts` and `aimModelCheck.test.tsx`.
