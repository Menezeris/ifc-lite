<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-394 edits saved as a version: surgical mutation evidence

`aimVersionSave.ts` and `aimVersionExport.ts` are new, so reverting them makes the test fail to load (INCONCLUSIVE). Each main decision
was checked with a mutation instead (patches are written mutant -> fixed). Every run ended `OBSERVED`; the records are in `summary.json`.

| Patch | Module | Mutation |
|---|---|---|
| `any-model-savable.patch` | `aimVersionSave.ts` | a model the host did not name is offered |
| `token-in-identity.patch` | `aimVersionSave.ts` | a renewed address is another model |
| `all-models-exported.patch` | `aimVersionExport.ts` | the other changed models are exported too |
| `archive-sent.patch` | `aimVersionExport.ts` | a zip with added files is sent to the import |

Live check: viewer build embedded in the AIM page of a local stack, storey renamed in the properties, saved and confirmed as the next version.

Replay: copy the patches outside the tree and run `scripts/check-test-revert-oracle.mjs --base <base> --only <module> --test <its test>
--mutation <patch> --ci --json`.
