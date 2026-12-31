<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-482 The surface made from the points of a scan: surgical mutation evidence

As in `../../aim-d479-scan-surface/mutations/`. The patches are written mutant to fixed; every run ended `OBSERVED` with restoration verified (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `surface-lies-on-its-side.patch` | `scanSurface.ts` | the vertical axis of the scan is ignored, the surface lies on its side |
| `surface-without-its-origin.patch` | `scanSurface.ts` | the surface is drawn away from the points by the origin of its file |
| `ready-surface-takes-over.patch` | `scansRunner.ts` | a surface that is ready later switches off the view somebody looks at |
