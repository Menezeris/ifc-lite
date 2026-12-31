<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-479 A scan as a coloured surface: surgical mutation evidence

The changed tests use exports that are new on this branch, so each main decision was checked with a mutation (as in `../../aim-d462-changes-on-drawings/mutations/`). The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `back-side-is-measured.patch` | `raycaster.ts` | a measurement lands on the back side of the surface, which is not drawn |
| `click-stops-at-the-surface.patch` | `textured-drawable.ts` | a click selects the whole scan instead of the element behind it |
| `photo-colours-converted-twice.patch` | `scanSurface.ts` | 8-bit colours of vertices are taken as linear, the surface is washed out |
| `surface-is-not-marked.patch` | `scanSurface.ts` | the surface is an ordinary mesh: lit, both sides, a click selects it |
| `both-views-stay-on.patch` | `scansRunner.ts` | the points stay on over the surface after the switch |
| `surface-keeps-the-old-place.patch` | `scanSurfaceRunner.ts` | a new placement of the scan does not move its surface |
