<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-305 addendum (smooth zoom of heavy drawings): surgical mutation evidence

The tests import new modules, so reverting production makes them fail to load and the CI revert oracle reports
INCONCLUSIVE. Each decision was checked with a surgical mutation instead (patches written mutant to fixed). Every run ended
`OBSERVED` with restoration verified; records in `summary.json`.

| Patch | Mutation | Test that went red |
|---|---|---|
| `fills-joined.patch` | fills and clips are joined like lines | `pdfLineJoin.test.ts` |
| `transparent-lines-joined.patch` | lines are joined on a page with transparency | `pdfLineJoin.test.ts` |
| `box-of-the-first-line.patch` | the joined path keeps the box of its first line | `pdfLineJoin.test.ts` |
| `whole-page-before-crop.patch` | the base raster does not wait for the crop | `pdfPageRasterEngine.test.ts` |
| `cancel-keeps-drawing.patch` | a cancelled job draws to the end | `pdfPageRasterEngine.test.ts` |
| `abort-not-sent.patch` | the worker does not hear of an aborted raster | `pdfPageRaster.test.ts` |
| `worker-lives-on.patch` | the worker keeps the drawing in memory after the last PDF tab closed | `pdfPageRaster.test.ts` |
| `crop-redrawn-on-every-pan.patch` | every small pan draws the crop again | `pdfSharpCrop.test.ts` |
| `full-base-behind-crop.patch` | the base raster stays at 4096 px behind a crop | `pdfSharpCrop.test.ts` |

`PdfDocumentView.tsx`, `rasterize.ts` and the worker itself were checked live in an embedded viewer, before and after, with
the roof plan of OCB (567 000 lines) and five other drawings.
