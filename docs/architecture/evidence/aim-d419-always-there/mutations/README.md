<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-419 Digitization always on the ribbon: surgical mutation evidence

The changed test uses state that is new on this branch, so each main decision was checked with a mutation (as in `../../aim-d405-model-check/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `button-gone-when-nothing-open.patch` | `AimModelCheckSlot.tsx` | the button is there only while something is open |
| `approved-pushes-the-scene.patch` | `aimModelCheck.ts` | an approved model replaces what is in the scene without a click |
| `first-run-opens-no-page.patch` | `AimModelCheckPanel.tsx` | a first run that still works opens an empty check in place of its page |
| `no-remark-when-nothing-open.patch` | `AimModelCheckPanel.tsx` | an approved model with nothing open takes no remark for the next correction |

The test is `aimModelCheck.test.tsx`.
