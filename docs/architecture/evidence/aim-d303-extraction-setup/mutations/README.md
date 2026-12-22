<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-303 (extraction setup in four steps): surgical mutation evidence

The tests import new modules or new exports, so reverting production makes them fail to load and the CI revert oracle
(`Changed tests observe production`) reports INCONCLUSIVE. Each decision was instead checked with a surgical mutation.

Each patch is written mutant→fixed; the oracle reverse-applies it. Every run ended `OBSERVED` (exit 0) with restoration
verified, against base `claude/project-thread-htxp5h` (`0bdaae10`; the three about sliding a wall against `5ea2efcb`). The
full records are in `summary.json`.

| Patch | Mutation | Test that went red |
|---|---|---|
| `corner-moves-alone.patch` | dragging a corner leaves behind the walls that meet in it | `wallPlan.test.ts` |
| `slide-takes-parallel.patch` | sliding a wall also bends the wall that runs on in the same direction | `wallPlan.test.ts` |
| `step-left-open.patch` | the step between a slid wall and the one that runs on stays open | `wallPlan.test.ts` |
| `corner-wall-cut-short.patch` | a wall standing in the corner of the step gets shorter with the slid wall | `wallPlan.test.ts` |
| `short-wall-accepted.patch` | a wall shorter than AIM takes is added | `wallPlan.test.ts` |
| `unchanged-wall-sent.patch` | walls nobody touched are sent as moved | `wallPlan.test.ts` |
| `corner-does-not-win.patch` | a point near a corner snaps to an axis instead | `wallPlan.test.ts` |
| `draft-kept-on-another-plan.patch` | unsaved walls of one floor plan stay over another one | `roomsView.test.ts` |
| `malformed-room-kept.patch` | a room without a number gets into the view | `roomsView.test.ts` |
| `sections-frame-the-model.patch` | far reaching sections decide the first view instead of the plans | `underlayBox.test.ts` |
| `hidden-drawings-framed.patch` | a drawing turned off is framed | `underlayBox.test.ts` |
| `region-out-of-raster.patch` | the cut of a page reaches past its raster | `underlayCrop.test.ts` |
| `page-texture-window.patch` | a cut texture is drawn with the window of the whole page | `underlayCrop.test.ts` |
| `drawing-before-stored.patch` | values printed on a drawing win over the stored ones | `passportSetup.test.tsx` |
| `half-position-saved.patch` | one coordinate without the other can be saved | `passportSetup.test.tsx` |
| `main-plan-not-kept.patch` | a sheet with a plan and a section loses its plan | `sectionUnderlays.test.ts` |
| `floor-not-cropped.patch` | a floor plan of a shared sheet shows the whole sheet | `section-plane.test.ts` |
| `crop-saved-as-region.patch` | saving turns a visual crop into a region | `section-plane.test.ts` |

React and renderer glue (`AimWallAxes`, `AimRoomsLayer`, `AimProjectGeoref`, `AimStoreyElevation*`, the pipeline of the
cut textures) was checked live in the viewer embedded in the shell, on a package of ten drawings.

## Replay

```bash
node scripts/check-test-revert-oracle.mjs --base <base> \
  --only apps/viewer/src/aim/wallPlan.ts --test apps/viewer/src/aim/wallPlan.test.ts \
  --mutation /tmp/mut/corner-moves-alone.patch --ci --json
```

Copy the patches outside the tree first: the oracle refuses a dirty tree.
