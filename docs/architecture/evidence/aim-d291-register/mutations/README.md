<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-291 point 15 register beside the model: surgical mutation evidence

The change adds the register actions of the AIM host (`register_database`, `register_files`, `register_list`) to
`apps/viewer/src/aim/aimHostActions.ts` and the list for the register in the new `aimRegisterList.ts`. The tests import
exports that do not exist on the base, so reverting production makes them fail to load and the CI revert oracle
(`Changed tests observe production`) reports INCONCLUSIVE. Each main decision was checked with a surgical mutation
instead.

Each patch is written mutant->fixed; the oracle reverse-applies it. Every run ended `OBSERVED` (exit 0) with restoration
verified, against base `origin/claude/project-thread-5kuohi` (the 16 Dec batch, ifc-lite #262). Records in `summary.json`.

| Patch | Module | Mutation | Test that went red |
|---|---|---|---|
| `register-announce-unfiltered.patch` | `aimHostActions.ts` | any announced string counts as a register action | `aimHostActions.test.ts` |
| `register-action-ungated.patch` | `aimHostActions.ts` | Databáza / Súbory are sent although the host did not announce them | `aimHostActions.test.ts` |
| `register-list-ungated.patch` | `aimHostActions.ts` | a list is sent although the host did not announce `register_list` | `aimHostActions.test.ts` |
| `register-list-column-without-set.patch` | `aimRegisterList.ts` | a property column without its set goes to the register | `aimRegisterList.test.ts` |
| `register-list-classes-repeated.patch` | `aimRegisterList.ts` | the scope classes keep repeats | `aimRegisterList.test.ts` |

`AimOpenInRegister.tsx`, the Register group of `DocumentsRibbonTab.tsx` and the link in `AimRecordsTab.tsx` are UI glue
with no unit test.

## Replay

```bash
node scripts/check-test-revert-oracle.mjs --base origin/claude/project-thread-5kuohi \
  --only apps/viewer/src/aim/aimHostActions.ts \
  --test apps/viewer/src/aim/aimHostActions.test.ts \
  --mutation /tmp/d291-mut/register-action-ungated.patch --ci --json
```

The `aimRegisterList` patches use `--only apps/viewer/src/aim/aimRegisterList.ts --test apps/viewer/src/aim/aimRegisterList.test.ts`.
