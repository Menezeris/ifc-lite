<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-381 values of the platform at an element: surgical mutation evidence

The change adds functions to `aimProperties.ts` (what of the pushed values an element shows) and `aimHostActions.ts` (the link to the history of an element) in `apps/viewer/src/aim/`. The tests import them, so reverting the files makes the tests fail to load and the CI revert oracle reports INCONCLUSIVE. Each main decision was checked with a surgical mutation instead. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `shown-ignored.patch` | `aimProperties.ts` | the element shows every pushed value, not only those the host names |
| `empty-value-shown.patch` | `aimProperties.ts` | a named value without content is shown empty |
| `shown-unchecked.patch` | `aimProperties.ts` | a message with a wrong list of names is taken |
| `platform-set-kept.patch` | `aimProperties.ts` | the set for filters stays among the property sets of the element |
| `active-guid-listed.patch` | `aimProperties.ts` | the current GlobalId is listed among the earlier ones |
| `history-without-announcement.patch` | `aimHostActions.ts` | the history is asked for although the host does not know the action |
| `history-always-announced.patch` | `aimHostActions.ts` | the link appears with an older host |

`AimInspectorTabs.tsx`, `AimPsetCards.tsx` and the wiring in `PropertiesPanel.tsx` were checked live in an embedded viewer on a digitized model, on a desktop and a phone.

## Replay

Clean checkout, patches copied outside the tree:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/aimProperties.ts \
  --test apps/viewer/src/aim/aimProperties.test.ts \
  --mutation /tmp/d381-mut/shown-ignored.patch --ci --json
```
