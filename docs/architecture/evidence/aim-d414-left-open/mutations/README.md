<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-414 approval with open points: surgical mutation evidence

The changed test imports exports that are new on this branch, so each main decision was checked with a mutation (as in `../../aim-d405-model-check/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `approved-without-asking.patch` | `AimModelCheckPanel.tsx` | open points are approved without saying what they are |
| `loss-does-not-stop.patch` | `AimModelCheckPanel.tsx` | a model that would take rooms from the project can be approved without a yes |
| `approved-takes-no-words.patch` | `aimModelCheck.ts` | an approved model takes no answers and remarks any more |

The test is `aimModelCheck.test.tsx`. The patch `approval-does-not-close.patch` of D-405 was written again, its lines moved.
