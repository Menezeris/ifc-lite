<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-305 (a drawing opens before the models): surgical mutation evidence

The tests import a new module, so reverting production makes them fail to load and the CI revert oracle reports
INCONCLUSIVE. Each decision was checked with a surgical mutation instead (patches written mutant to fixed). Every run ended
`OBSERVED` with restoration verified; records in `summary.json`.

| Patch | Mutation | Test that went red |
|---|---|---|
| `first-raster-releases.patch` | models start after the first raster, although the resized pane rasters again | `docFirst.test.ts` |
| `no-limit.patch` | a drawing that never finishes holds the models for good | `docFirst.test.ts` |
| `closed-still-holds.patch` | a closed document still holds the models | `docFirst.test.ts` |
| `any-document-releases.patch` | another document's page releases the models | `docFirst.test.ts` |
| `models-do-not-wait.patch` | `DOCUMENT_OPEN` of a PDF does not hold the parse | `docBridge.early.test.ts` |
| `underlay-stays-off.patch` | the underlay of a drawing opened before the models stays off | `docBridge.early.test.ts` |

The veil over the 3D area only and the page keeping its last raster (`AimBridgeMount.tsx`, `PdfDocumentView.tsx`) were
checked live in an embedded viewer.
