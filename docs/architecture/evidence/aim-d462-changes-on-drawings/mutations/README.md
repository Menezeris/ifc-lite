<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-462 Changes drawn on any drawing: surgical mutation evidence

The changed tests use exports that are new on this branch, so each main decision was checked with a mutation (as in `../../aim-d458-chosen-model/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `label-is-chosen.patch` | `realityElements.ts` | a label near a mark is ticked although no model says the element is there |
| `slab-hides-the-wall.patch` | `realityElements.ts` | the slab under everything comes before the wall |
| `arrow-is-its-whole-box.patch` | `realityElements.ts` | an arrow is about everything along it, not about its tip |
| `other-storeys-are-offered.patch` | `realityElements.ts` | walls of the storeys above are offered on a plan |
| `new-thing-has-no-room.patch` | `realityElements.ts` | a new line does not choose the room it lies in |
| `kept-project-wins.patch` | `docIssueModel.ts` | the BCF project the browser kept from the last visit stays instead of the topics of the host |
| `address-has-no-marks.patch` | `docIssueModel.ts` | the marks are not in the address, so a .bcfzip loses them |
| `dimension-without-a-number.patch` | `docMarkup.ts` | a dimension without its length is accepted |

The tests are `realityElements.test.ts`, `docIssueModel.test.ts` and `docMarkup.test.ts`.
