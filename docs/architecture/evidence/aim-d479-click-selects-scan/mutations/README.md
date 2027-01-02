<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-479 A click selects a scan (2 Jan 2027): surgical mutation evidence

The test uses exports that are new on this branch, so each main decision was checked with a mutation (as in `../../aim-d479-scan-surface/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `click-goes-through-the-scan.patch` | `scanSelect.ts` | an element far behind the scan is selected instead of the scan |
| `element-under-the-scan-is-lost.patch` | `scanSelect.ts` | an element close under an aligned scan cannot be clicked |
| `hidden-scan-keeps-its-card.patch` | `scanSelect.ts` | the card stays open for a scan hidden elsewhere |
| `take-off-leaves-the-points.patch` | `scanSelect.ts` | taking a scan off leaves its points on the scene |
