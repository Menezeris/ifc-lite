<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-291 point 16 Author tab only for a model open for edits: surgical mutation evidence

The host sends `EDIT_ALLOWED {allowed}`; in the AIM profile the Author tab, the commands of the edit features and the
edit panels stay hidden until it allows edits (`apps/viewer/src/aim/aimUiProfile.ts`, new `aimEditGate.ts`). The
tests import exports that do not exist on the base, so the CI revert oracle reports INCONCLUSIVE; each main decision was
checked with a surgical mutation instead.

Each patch is written mutant->fixed; the oracle reverse-applies it. Every run ended `OBSERVED` (exit 0) with restoration
verified, against base `origin/claude/project-thread-5kuohi` (the 16 Dec batch, ifc-lite #262). Records in `summary.json`.

| Patch | Module | Mutation | Test that went red |
|---|---|---|---|
| `edit-command-ungated.patch` | `aimUiProfile.ts` | edit commands and the Author tab show without EDIT_ALLOWED | `aimUiProfile.commands.test.ts` |
| `edit-panels-listed.patch` | `aimUiProfile.ts` | the rail lists the edit panels without EDIT_ALLOWED | `aimEditGate.test.ts` |
| `edit-notify-unchanged.patch` | `aimUiProfile.ts` | the same value again re-renders the listeners | `aimEditGate.test.ts` |
| `edit-message-any-source.patch` | `aimEditGate.ts` | an EDIT_ALLOWED from any source is applied | `aimEditGate.test.ts` |

The AIM-FORK lines in `RibbonToolbar.tsx` and `useRailPanelIds.ts` (re-render on change) are glue with no unit test.

## Replay

```bash
node scripts/check-test-revert-oracle.mjs --base origin/claude/project-thread-5kuohi \
  --only apps/viewer/src/aim/aimUiProfile.ts \
  --test apps/viewer/src/aim/aimUiProfile.commands.test.ts \
  --mutation /tmp/d291-mut16/edit-command-ungated.patch --ci --json
```

The other patches use `--test apps/viewer/src/aim/aimEditGate.test.ts` (and `--only apps/viewer/src/aim/aimEditGate.ts`
for `edit-message-any-source`).
