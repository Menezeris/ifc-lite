<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-405 check of the agent's model: surgical mutation evidence

`apps/viewer/src/aim/aimModelCheck.test.tsx` imports modules that are new on this branch, so reverting them makes the test fail to load and the CI revert oracle reports INCONCLUSIVE. Each main decision was checked with a mutation instead. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `click-keeps-list.patch` | `aimModelCheck.ts` | a click on another element does not show its properties |
| `approval-does-not-close.patch` | `aimModelCheck.ts` | after the approval the check stays open |
| `refusal-is-success.patch` | `aimModelCheck.ts` | a refused write counts as saved, so the words of the person are lost |
| `corrected-model-takes-remarks.patch` | `aimModelCheck.ts` | the model takes remarks while its correction runs |
| `choices-numbered-first.patch` | `aimModelCheckStore.ts` | the choices of the agent are numbered before the questions, unlike in the platform |

Replay on a clean checkout, with the patch copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/claude/project-thread-htxp5h \
  --only apps/viewer/src/aim/aimModelCheck.ts --test apps/viewer/src/aim/aimModelCheck.test.tsx \
  --mutation /tmp/click-keeps-list.patch --ci --json
```

`choices-numbered-first.patch` uses `--only apps/viewer/src/aim/aimModelCheckStore.ts`.
