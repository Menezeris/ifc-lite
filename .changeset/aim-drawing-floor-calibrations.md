---
"@ifc-lite/drawing-underlay": minor
---

A sheet with several drawings: `parseGeorefV2Floors` and `serializeFloorCalibration` read and write the floor plan entries of `calibrations[]`, each cropped to its `region` (or `crop`). A region may also be the host's `[x, y, w, h]` in percent of the page and is saved that way, and a floor plan with a region is drawn cropped to it.
