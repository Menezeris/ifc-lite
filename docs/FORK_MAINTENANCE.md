# Fork Maintenance — syncing `AssetinSpace/ifc-lite` with upstream

This repository is a **fork** of the upstream project
[`LTplus-AG/ifc-lite`](https://github.com/LTplus-AG/ifc-lite) (MPL-2.0). We track
upstream releases and periodically merge them in, while keeping our own **AIM
integration layer** on top.

> **One-way relationship.** Fetching/merging from upstream is read-only on their
> side — `LTplus-AG/ifc-lite` never sees anything we do. Nothing is ever pushed
> there unless we explicitly open a pull request against their repo (we don't,
> today). All sync work happens inside our own fork.

## How our changes are structured

Our custom code is deliberately kept as a **layer**, so upstream updates collide
with it as little as possible:

| Kind | Where | Conflict risk on sync |
|---|---|---|
| **Isolated layer** (new files, upstream has none) | everything under `apps/viewer/src/aim/` | none |
| **Wiring** (small edits into upstream files) | see table below | low, but real |
| **Generic bug-fixes** we keep local | drag-across-iframe fix in `FloatingPanel.tsx`, `SidebarDock.tsx`, `SidebarPanelHost.tsx`, `ViewerLayout.tsx` (`useDraggablePanel.ts` went away in the 2026-12 sync: upstream deleted the hook) | occasional |

### Wiring touchpoints (where merge conflicts can appear)

Every custom edit inside an upstream file is bracketed with sentinel comments so
a conflict is obvious and trivially resolvable — **keep our side**:

```
// >>> AIM-FORK: <what & why>
... our code ...
// <<< AIM-FORK
```

Where the closing sentinel would push a file over the 400-line module-size rule
(or past its allowlist row), a one-line marker that counts the lines is allowed
instead: `// AIM-FORK (<ref>): next N lines, <what>`. Trimming fork comments to
fit is a comment-only diff, so the revert oracle treats it as not applicable;
merging fork code lines to save space is not, and needs a test.

**This table is generated from the sentinels — regenerate it, don't hand-patch it:**

```bash
git grep -n ">>> AIM-FORK" -- apps/ packages/
```

| File | Blocks | What we add |
|---|---|---|
| `apps/viewer/index.html` | 4 | branded title, assetin favicons, Inter font, brand colours (D-070) |
| `apps/viewer/src/bootstrap.tsx` | 1 | assetin design-kit import order — tokens first, after `index.css` (D-070; upstream moved the entry imports here from `main.tsx`) |
| `apps/viewer/src/components/viewer/ViewerRoot.tsx` | 2 | `<AimBridgeMount />` before `ViewerLayout` (upstream split `App.tsx` into `ViewerRoot.tsx` in the 2026-12 sync) |
| `packages/parser/src/index.ts` | 1 | export of the host-supplied property sets (`supplemental-properties.ts`, AIM D-249); `columnar-parser.ts` imports `readPropertySetsWithSupplied` as `readPropertySets` on its one marked import line, so `extractPropertiesOnDemand` appends the AIM set by GlobalId (read-only, never a mutation) |
| `apps/viewer/src/store/slices/drawing2DSlice.ts` | 2 | AIM 16 Dec: default `show3DOverlay` off inside the AIM host (`aim/aimDrawingOverlay.ts`), no 2D drawing floating over a toolbar cut; one-line blocks, the module-size budget is raised by the one import line |
| `apps/viewer/src/components/viewer/ViewportOverlays.tsx` | 2 | in the AIM profile the point cloud panel does not open by itself over a scan (AIM D-345); import + early return |
| `apps/viewer/src/components/viewer/referenceSelection.ts` | 1 + 1 one-line | after the pick of Select, `useAimScans.pick` decides whether the click belongs to a LiDAR scan (`aim/scanSelect.ts`, AIM D-479 addition of 2 Jan 2027) |
| `apps/viewer/src/hooks/ingest/pointCloudAlignmentRegistry.ts` | 4 | a scan placed by the AIM host, rotation included (`aim/scanPlacement.ts`, AIM D-345): `hostPlacement` of an entry wins in `matrixFor`, so a reframe, a realign and the export keep it; `setHostScanPlacement`, `hostPlacedCloud` |
| `apps/viewer/src/hooks/useDrawing2DPersistence.ts` | 2 | AIM 16 Dec: a restored per-model entry keeps `show3DOverlay` off inside the AIM host (`aim/aimDrawingOverlay.ts`) |
| `apps/viewer/src/hooks/useModelUrlAutoload.ts` | 3 | `?models=` federated autoload + origin allowlist (`lib/autoload.ts`), `AUTOLOAD_COMPLETE_EVENT` for AimBridge, gzip revision archives with the plain model name (`aim/modelFile.ts`, AIM D-135); the multi-URL loop lives in `aim/autoloadModels.ts`: concurrent downloads, parsed-model cache, `LOAD_PROGRESS` / `FIRST_GEOMETRY` to the host (AIM #308) |
| `apps/viewer/src/hooks/useIfcLoader.ts` | 5 | AIM #308 on top of **upstream's own federated cache** (upstream #8438, adopted in the 2026-12 sync; our `federatedCacheHit.ts` was dropped): the key carries the shared RTC origin (`aim/federatedCacheKey.ts`), AIM's lower `federatedCache.minSize` floor, and the write passes the instancing-only maps; AIM D-290: a local cache miss asks for the parsed cache AIM prepared at publish (`aim/remoteModelCacheLoad.ts`, served through the normal hit path) |
| `apps/viewer/src/hooks/useIfcCache.ts` | 2 | `saveToCache` passes the instancing-only maps to `setCached` (AIM #308) |
| `apps/viewer/src/hooks/ifcCacheDecode.ts` | 1 | a cache hit spreads the stored instancing-only maps back into the geometry (AIM #308) |
| `apps/viewer/src/services/ifc-cache.ts` | 6 | `instancedGeometry` (hashes, boxes, volumes of instancing-only elements) stored beside the entry, which the binary format does not carry (AIM #308) |
| `apps/viewer/src/services/cacheService.ts` | 2 | the same `instancedGeometry` field on `CacheEntryMeta` / `CacheResult` (AIM #308) |
| `apps/viewer/src/utils/ifcConfig.ts` | 1 | `CACHE_MESH_ONLY_MAX_SIZE` 400 MB -> 1 GB: a large model is prepared on the server and the viewer has to ask for it (AIM D-387) |
| `apps/viewer/src/hooks/symbolic-parse-cache.ts` | 2 | the overlay worker of a source of 64 MB and more gets only the grids and annotations with what they refer to (`aim/overlaySubset.ts`), not two copies of the whole file (AIM D-387) |
| `rust/cache/`, `rust/processing/` | marked blocks and new options | `ifc-build-cache` can write exactly what the AIM viewer asks for: `--frame world`, `--skip-small-cuts`, `--omit-source-hash`, the mesh frame in the entry (`wasmRtcFrame`), mimalloc in the static binary. Defaults are unchanged, so upstream's own tests hold; candidates for an upstream PR (AIM D-387) |
| `apps/viewer/src/hooks/modelLoadOptions.ts` | 3 | `federatedCache?: { minSize? }` on `ModelLoadOptions`, passed through `FederationAddModelOptions` (AIM #308); `prepareGlb` in it makes the meshes of a GLB another way (a scanned surface, `aim/scanSurface.ts`, AIM D-479), read on one line of the GLB branch of `useIfcLoader.ts` |
| `apps/viewer/src/hooks/useIfcFederation.ts` | 1 | `addModel` passes `federatedCache` to `loadFile` (AIM #308) |
| `apps/viewer/src/components/viewer/ViewerLayout.tsx` | 6 | D-075 document pane in the center split (around upstream's `ModelWorkspaceSplit`) and the AIM D-132 view tab bar above it; the pane logic lives in `aim/useAimCenterPanes.ts`; since AIM D-182 the pane content is `aim/AimCenterPane.tsx` (the document, or the requirements library tab). The D-072 2D plan pane (`DrawingPlanPane`) is no longer mounted (D-161) |
| `apps/viewer/src/components/viewer/presentation/PresentationPanel.tsx` | 2 | Save works with an empty basket: `handleSaveCurrent` runs `executeBasketSet()` first ("=": selection, else everything visible) and the button is no longer disabled by an empty basket (AIM D-161) |
| `apps/viewer/src/components/viewer/CommandPalette.workspace-child-access.test.tsx` | 2 | upstream's #8947 test expects Save disabled on an empty collection; with D-161 it stays enabled (one-line markers, test lines) |
| `apps/viewer/src/components/viewer/presentation/PresentationViewCard.tsx` | 2 | "Open in a new tile" button on a view card: `AimOpenViewInTile` (lazy-loads the tile logic on click) shows the view in a new tile next to the 3D view (AIM D-161, step 4) |
| `apps/viewer/src/components/viewer/BCFPanel.tsx` | 3 | Inside the AIM host the topic list is wrapped by the lazy `aim/AimTopicList.tsx` (filters 3D / PDF / document / entity / whole project as in `bcf_topic_list`; a click also opens the topic's 3D viewpoint or the document page with its region via `aim/topicOpen.ts`); outside the host the upstream `BCFTopicList` renders unchanged (AIM #199, point 3) |
| `apps/viewer/src/components/viewer/MobileBottomSheet.tsx` | 1 | `z-50` so sheets sit above the full-screen plan/document overlays |
| `apps/viewer/src/components/viewer/PropertiesPanel.tsx` | 11 | AIM \| IFC inspector tabs + `<AimCard />`, native content wrapped, mobile scroll host (D-077); a property focus from the chat highlights the row without entering edit mode (AIM D-113); the Quantities tab gets `<AimVerifyBar />` and passes `aimVerify` to the occurrence quantity sets only (AIM D-185 UI); the panel stays on the room a quantity check deselected in the scene (`useAimPanelPinned`, AIM D-185 UI 3. 11.) |
| `apps/viewer/src/components/viewer/properties/QuantitySetCard.tsx` | 5 | quantity verification (AIM D-185 UI): optional prop `aimVerify` (type + signature), the status square `<AimQtoVerifyBadge />` before the copy button and the lazy detail `<AimQtoVerifyDetail />` under the value; logic in `aim/aimVerify.ts`, nothing renders outside the AIM host |
| `apps/viewer/src/components/viewer/properties/DocumentCard.tsx` | 4 | an IFC document whose Location is a relative path (`../Dokumentacia/X.pdf`) opens the stored copy from the host's document library: Identification and Location become links when `aim/docReferenceLink.ts` finds exactly one library document with that Identifikácia or file name (`aim/AimDocumentReferenceLink.tsx`, AIM 9. 12. 2026) |
| `apps/viewer/src/lib/appearance/pdf/browser-backend.ts` | 1 | pdf.js **legacy build** and its worker (AIM #97): the modern build needs `Map.getOrInsertComputed` and `Math.sumPrecise`, so Safari < 26.2 (all of iOS 18) and Chrome < 147 could not draw a page; guarded by `aim/pdfjs-legacy-build.test.ts` |
| `apps/viewer/src/lib/pdf/rasterize.ts` | 2 | the same legacy build for the drawing underlay rasterizer (AIM #97); decoder data for masked images from `aim/pdfDecoderData.ts` (AIM #238) |
| `apps/viewer/src/components/documents/PdfDocumentView.tsx` | 2 | page region from the AIM chat (D-117): one import and one `useAimDocRegion` call from `aim/docRegion.ts`, one-line blocks because the file sits at its module-size budget; the same call draws the text highlights (D-123), no further edit |
| `apps/viewer/src/components/documents/PdfDocumentView.tsx` | 2 | stable page width (AIM #239): the body-width observer is replaced by one `useAimDocBodyWidth` call from `aim/useDocBodyWidth.ts` (a scrollbar toggling the width shook the page at 100 % zoom), plus `scrollbarGutter: 'stable'` on the scroller |
| `apps/viewer/src/components/documents/PdfDocumentView.tsx` | 2 | camera position and view direction on a calibrated plan (AIM D-161 step 8, #282): one import and one `<AimPlanMarker>` in `PdfPage`, one-line blocks; works in a tab and in a tile because both mount this reader; the site note pins (AIM D-272) render inside it, no further edit |
| `apps/viewer/src/components/documents/PdfDocumentView.tsx` | 5 | drawing first, models after it (AIM D-305): one import and `docFirst` calls from `aim/docFirst.ts` at the start and end of a page raster and on a failed open; a page in view keeps its last raster, scaled, until the next one is ready (the cleanup no longer empties it) |
| `apps/viewer/src/components/documents/PdfDocumentView.tsx` | 22 | smooth zoom of heavy drawings (AIM D-305 addendum): rasters come from `aim/pdfPageRaster.ts` (a worker, main thread as fallback) with an AbortSignal, so a zoom step already left stops drawing; the crop geometry moved to `aim/pdfSharpCrop.ts` (a crop that still covers the view is not drawn again, a page much larger than the view gets a 2048 px base raster) |
| `apps/viewer/src/lib/pdf/rasterize.ts` | 11 | the same (AIM D-305 addendum): an optional AbortSignal cancels the pdf.js render task, `joinPageLines` (`aim/pdfLineJoin.ts`) joins the short lines of CAD drawings before pdf.js keeps them, CPU canvases as in pdf.js itself |
| `apps/viewer/src/components/documents/ImageDocumentView.tsx` | 1 | `crossOrigin="anonymous"` on the picture, so the request names the viewer's origin; the AIM host gives a file to nobody else (AIM D-307) |
| `apps/viewer/src/components/viewer/HierarchyPanel.tsx` | 2 | AIM tree decorations — row → IFC GlobalId → badge counts (D-077), one import from `aim/hierarchyPanel.ts` because the file sits at its module-size budget; AIM LAYERS moved to the `aim-layers` panel (D-104); the rows of provisions for voids follow their class (D-444) |
| `apps/viewer/src/components/viewer/toolbar/ClassVisibilityMenu.tsx` | 2 | in the AIM profile the row of IfcVirtualElement is called "Provisions for voids" (D-444), one import |
| `apps/viewer/src/components/viewer/ribbon/tabs/AnalyzeTab.tsx` | 2 | `<AimVerifyAnalyze />`, the group Overovanie beside the validation of data (D-444), one import |
| `apps/viewer/src/components/viewer/hierarchy/ModelHeaderRow.tsx` | 2 | `<AimModelRevision />` model revision pill on MODELS rows (D-089) |
| `apps/viewer/src/components/viewer/properties/ModelMetadataPanel.tsx` | 2 | register name of the model as the title instead of the stored file name (AIM D-340) |
| `apps/viewer/src/components/viewer/lists/ListPanel.tsx` | 2 | `useAimListAutoRun(handleExecuteList, hasData)` (import + one call): `open_list run=true` runs the table after opening, logic in `aim/aimListRun.ts` (D-148) |
| `apps/viewer/src/components/viewer/BCFPanel.tsx` | 2 | "Import to AIM" button next to the upstream import: `AimBcfImportLazy` (lazy, embed only) sends the .bcfzip to the host as `BCF_IMPORT` and shows `BCF_IMPORTED`; the viewer holds no token, the host writes it (logic in `aim/aimBcfImport.ts`, `aim/bcf-import-protocol.ts`) |
| `apps/viewer/src/components/viewer/lists/ListResultsTable.tsx` | 8 | `useAimListTable({...})` (import + one call below `handleExport`): sort, quick search, sums, upstream "Color by" and the export offer from chat over the table's local state, and what the table shows for `view_state`; the `actions` prop also renders the returned highlighted download button (one-line block); logic in `aim/aimListTable.ts`, button `aim/AimListExportCue.tsx` (lazy) (D-149); the same call also takes the "visible only" filter, the column widths and the highlight classes (`aimHl.*` in the header, the rows, the cells and the totals row, one-line blocks) of AIM #274, #275, #276 |
| `packages/lists/src/engine.ts` | 2 | `spatial` column levels `Referenced`, `Boundary`, `Aggregate` (IFC relations beyond the containment tree, AIM #277): one import and one delegating block, logic in the new `relation-levels.ts` |
| `packages/lists/src/types.ts` | 1 | `ListDataProvider.getReferencedInNames` / `getSpaceBoundaryNames` (AIM #277) |
| `apps/viewer/src/lib/lists/adapter.ts` | 2 | `...relationNameHooks(store)` (import + one line): the provider methods over the inverse `IfcRelReferencedInSpatialStructure` / `IfcRelSpaceBoundary` edges, logic in the new `aim/aimRelationNames.ts` (AIM #277) |
| `packages/lists/src/engine.ts`, `packages/lists/src/types.ts` | 1 each | `host` column source (AIM D-174, #277): `ColumnDefinition.source` gains `'host'`, `ListDataProvider.getHostValue`, one `case 'host'` in the column switch |
| `apps/viewer/src/lib/lists/adapter.ts` | 1 | `getHostValue` over `aim/aimHostColumns.ts` (import + one line, AIM D-174) |
| `apps/viewer/src/components/viewer/lists/ListBuilder.tsx` | 1 | `SOURCE_TAG.host` for the new column source (AIM D-174) |
| `apps/viewer/src/components/viewer/useColorOverlaySync.ts` | 2 | a space is never painted in a solid colour (AIM D-173, #298): `withoutOpaqueSpaces` between the pending colours and `scene.setColorOverrides`, the one place every colour path passes; logic in `aim/aimSpaceColor.ts` |
| `apps/viewer/src/components/viewer/ids-studio/IdsStudioPanel.tsx` | 2 | `<AimIdsBarLazy target="studio" />` (import + one line below the header): "Save to AIM" bar for the IDS stored in AIM, only inside the AIM host; logic in `aim/aimIds.ts`, bar `aim/AimIdsBar.tsx` (lazy) (AIM D-162) |
| `apps/viewer/src/components/viewer/IDSPanel.tsx` | 2 | `<AimIdsBarLazy target="validation" runValidation={runValidation} />` (import + one line at the top of the body): "Save to AIM" and the run requested from the AIM chat (AIM D-162) |
| `apps/viewer/src/hooks/useIDS.ts` | 3 | `runValidation(targetModelId?, onlySpecificationId?)`: optional second argument runs one specification (`onlySpecification` from `aim/aimIdsSpec.ts`, pure and tiny), the type and the signature are replaced inside blocks (AIM D-162) |
| `apps/viewer/src/components/viewer/ClashPanel.tsx` | 2 | `<AimClashBarLazy runPreset={runPreset} />` (import + one line at the top of the panel body): "Save to AIM" and the run requested from the AIM chat, only inside the AIM host; logic in `aim/aimClash.ts`, bar `aim/AimClashBar.tsx` (lazy). The file's module-size budget in `scripts/module-size-allowlist.txt` is raised by these 3 lines (AIM D-164) |
| `apps/viewer/src/components/viewer/BottomStrip.tsx` | 2 | `useAimStripMaximize(...)` (import + one call): `open_list maximize` maximizes the strip with the Lists panel through the strip's own `isMaximized` state; logic in `aim/aimStripMaximize.ts` (D-149) |
| `apps/viewer/src/components/viewer/properties/RelationshipsCard.tsx` | 3 | `<AimDerivedRelations />` AIM group in Relationship records + its rows in the card count (D-089) |
| `apps/viewer/src/components/viewer/hierarchy/HierarchyNode.tsx` | 4 | AIM badge icons + per-GUID counts (D-077) |
| `apps/viewer/src/components/viewer/Viewport.tsx` | 2 | `useDrawingUnderlay` (D-072) |
| `apps/viewer/src/components/viewer/ViewportContainer.tsx` | 4 | Reality Capture pin layer (D-073; it also mounts the 2D room fill `aim/AimRoomFillLayer.tsx`, AIM D-119), calibration / split-view overlays (D-072) |
| `apps/viewer/src/hooks/useDrawingUnderlay.ts` | 16 | underlays on/off in 3D (D-133 addendum); with a horizontal cut only the underlay of the storey below it is drawn (`aim/underlayAtCut.ts`, D-161), the others are hidden, not removed, and one rasterization per drawing survives cut changes (`aim/underlayRasterGate.ts`, injectable `rasterize`, AIMviewer #376); vertical section underlays (AIMviewer #284, D-179): `underlaysAtCut` hides them under a horizontal cut, the placement key covers `plane` / `region`, `backOpacity` for the faint back side; every underlay starts off in 3D whatever its saved `visible` (only a session override turns one on, `underlayIn3d`), and the locked plan view draws only the underlay of `underlayActiveStoreyGuid` (AIM 2026-11-02); the page raster runs in a Web Worker on an OffscreenCanvas (`aim/underlayRasterClient.ts`, `aim/underlayRaster.worker.ts`, lazy), the main-thread pdf.js raster is only the fallback (AIM 2026-11-02, underlay without freezing); `rasterizeUnderlayForCanvas` exports the same raster for the 2D drawing (AIM 2026-12-18) |
| `apps/viewer/src/components/viewer/DrawingUnderlayPanel.tsx` | 10 | one-line blocks (the file sits at its module-size budget): the import line shared with #280, a guard hook call and one check in Calibrate; Calibrate on a section underlay shows a note instead of the storey flow, which would turn it into a plan (`aim/sectionCalibrateNote.ts`, AIMviewer #284); the row eye shows and toggles the session 3D state instead of the saved `visible` (`useAimRowPlacement`, `toggleAimUnderlay` in `aim/AimUnderlayRowNoteLive.tsx`; every underlay starts off, AIM 2026-11-02), so `setUnderlayVisible` is no longer read here; in the AIM profile (`?ui=aim`, AIM 2026-12-18) the storey picker filters the list (All storeys by default, "No storey / sections"), "Add PDF" is gone (upload belongs to the register) and a row starts its calibration when the AIM tab's Podklady menu asks for it (`aim/aimUnderlayPanel.ts`, `aim/AimStoreyFilterOptions.tsx`) |
| `apps/viewer/src/components/viewer/Drawing2DCanvas.tsx` | 2 | one-line blocks (module-size budget): our calibrated PDF underlays (eye on, storey below the plan cut) join upstream's reference images in the 2D drawing canvas (`aim/aimDrawingUnderlays.ts`, AIM 2026-12-18); not yet in the SVG/PDF export |
| `apps/viewer/src/components/viewport-ui/scene/OverlayDefs.tsx` | 1 | glow filter uses a fixed user-space region: the bbox-relative one collapsed on perfectly vertical or horizontal lines (zero-width bbox), so such measurement lines were not drawn (AIMviewer #391) |
| `apps/viewer/src/components/viewer/DrawingPlanPane.tsx`, `DrawingLocationOverlay3D.tsx` | 1 each | a section underlay bound to a storey is not that storey's plan (AIMviewer #284) |
| `packages/drawing-underlay/src/placement.ts`, `world-transform.ts`, `pdf-plane-pipeline.ts`, `shaders/pdf-plane.wgsl.ts`, `index.ts` | 2, 3, 7 (one-line, module-size budget), 2, 1 | vertical section underlays from `georefV2` (AIMviewer #284, D-179): optional `plane` / `region` / `source` on a placement, `placementWorldCorners` delegates to the new `section-plane.ts`, a texture window and a fainter back side (`backOpacity`, `front_facing` in the fragment shader) in the pipeline |
| `apps/viewer/src/components/viewer/viewport-render-options.ts` | 2 | drawing-view storey cut wins over the Section clip (`aim/underlayCut.ts`, D-072) |
| `apps/viewer/src/components/viewer/selectionHandlers.ts` | 2 | underlay calibration model-point pick (`aim/underlayPick.ts`, D-072) |
| `apps/viewer/src/components/viewer/useMouseControls.ts` | 2 | drag pans instead of orbiting only while an underlay calibration runs (D-072, D-161: a stale lock never blocks orbit); Ctrl/Cmd+wheel moves the cut while it is active |
| `apps/viewer/src/hooks/useFloorplanView.ts` | 2 | `StoreyInfo` alias + projection/camera selectors for the calibration drawing view (D-072). The split / plan-full entry points (`enterSplitView`, `enterPlanView`) stay as upstream-shaped code, no AIM surface calls them since D-161. `storeyOptions` give IFC heights, upstream's storey list counts from the placed scene (D-477) |
| `apps/viewer/src/components/viewer/dragNavigation.ts` | 3 | In the plan of the 3D \| 2D switch a drag pans, exactly with the pointer (`aim/planPan.ts`, D-477) |
| `apps/viewer/src/components/viewer/useAnimationLoop.ts` | 2 | `planFrame` around the options of the ordinary frame: the clean plan paints itself and leaves the model's surfaces out (`aim/plan2dStore.ts`, D-477) |
| `apps/viewer/src/components/viewer/ribbon/ribbon-tabs.ts`, `RibbonToolbar.tsx` | 1, 2 | fork-only **AIM** ribbon tab (id `documents`): the strip entry in `RIBBON_TABS` (upstream moved it to `ribbon-tabs.ts`) and the band mount (D-072/D-075, Derivations group D-089) |
| `apps/viewer/src/components/viewer/ribbon/RibbonToolbar.tsx` | 1 import, 1 | "Save as a new version" beside Export modified IFC (AIM D-394, `src/aim/AimSaveVersionButton.tsx`); shows only while a model the host named in `EDIT_ALLOWED {versions}` has edits |
| `apps/viewer/src/store/constants.ts` | 1 | `'documents'` added to `RibbonTabId` |
| `apps/viewer/src/store/index.ts` | 1 | fork-only store slices (underlays D-072, documents D-075, identifier links D-076) |
| `apps/viewer/src/store/teardown-registry.ts` | 2 | the fork slices' session-reset teardowns (`slices/*Slice.teardown.ts`) |
| `apps/viewer/src/store/store-sync.ts` | 1 | fork panels in `SIDEBAR_PANEL_FLAGS` |
| `apps/viewer/src/store/createViewerActions.ts` | 2 | fork panel flags in `openWorkspacePanel` / properties reveal |
| `apps/viewer/src/lib/panels/registry.ts` | 5 | AIM rail group `aim`, first of all groups (D-104), and the fork-only workspace panels `documents`, `aim-layers`, `drawing-underlay` in it, appended last |
| `apps/viewer/src/lib/panels/renderPanelBody.tsx` | 4 | bodies of the three fork panels; `<AimRealitySlot>` (the list of the layer Reality of a drawing, AIM D-413) and `<AimModelCheckSlot>` around Properties (one-line block and their imports): the check of the drawing agent's model stands there while it is open (AIM D-405, `aim/AimModelCheckSlot.tsx`), otherwise it renders its child unchanged |
| `apps/viewer/src/components/viewer/properties/EntityHeader.tsx` | 2 | one-line blocks: `<AimCheckRemarkSlot />` under the name of the element, "Remark for the agent" while the model waits for its check (AIM D-405) |
| `apps/viewer/src/components/viewer/MobilePanelLauncher.tsx`, `MobilePanelSheet.tsx` | 2, 3 | a phone has no ribbon: `Check` first in the list of panels, and its title on the sheet (AIM D-405); `Underlays` after it (AIM D-371), then the records from site with the switch of the pins (AIM D-448) |
| `components/viewer/sidebar/ActivityBar.tsx`, `components/viewer/sidebar/ActivityBarOverflow.tsx`, `components/viewer/ribbon/PanelGroupBrowser.tsx` | 3, 2, 3 | Less used panels under More in the AIM profile (AIM, UI audit 24 Dec 2026): the rail and the ribbon's panel browser show `AIM_MAIN_PANELS` (`aim/aimUiProfile.ts`) and every open panel at once, the others wait in the rail's own overflow menu and in a submenu. Outside the profile both are as upstream. `aim/panelsMore.test.tsx` fails when a sync undoes it |
| `components/viewer/sidebar/SidebarDock.tsx`, `components/viewer/sidebar/ActivityBar.tsx`, `components/extensions/ExtensionDockHost.tsx`, `hooks/usePanelControls.ts`, `lib/panels/rendered-panels.ts` | 3, 3, 2, 1, 1 | the right column is not drawn when all of its panels float or are in windows of their own (`aim/rightPane.ts`, `aim/useRightPaneEmpty.ts`), so the 3D takes its place (Samuel 28 Dec 2026); the rail's button then brings it back, closing the floating Properties leaves it closed, and the lower half of a split takes the whole column. `aim/rightPaneEmpty.test.tsx` fails when a sync undoes it. Upstream draws an empty column |
| `apps/viewer/src/main.tsx`, `components/viewer/surface-command-features.ts`, `lib/panels/availability.ts`, `lib/fast-path/startFastPath.ts`, `components/viewer/ribbon/tabs/ViewTab.tsx` | 1, 2 (one-line + block), 2, 2, 3 + one-line | AIM profile `?ui=aim` (AIM, Samuel 16 Dec 2026): `mountViewer` gets the catalogue features off from `aim/aimUiProfile.ts` through upstream's own runtime config, plus the "Follow work" default off and every side panel closed at the start, with the Hierarchy remembered as the person leaves it (`aim/aimUiDefaults.ts`, `aim/aimPanelsStart.ts`, AIM D-454); `isSurfaceCommandAvailable` also asks `isAimHiddenCommand` (commands without a catalogue switch: statics, reset colours, centreline, site context, flood check...); `isPanelOffered` leaves the fork panels out of the rail; `pageCanOpenModels` stays true with every file source off; the View tab drops the empty Structural group. `aim/aimUiProfile*.test.ts` fail when an upstream sync renames an id |
| `apps/viewer/src/lib/panels/availability.ts`, `lib/agent-tools/operations/coverage-audit.ts` | 1 each | the three fork panels in upstream's per-panel records (feature switch: `view.drawings`, `data.documents`, `data.layers`; audit family `coordination`), added in the 2026-12 sync |
| `apps/viewer/src/components/documents/DocumentsPanel.tsx` | 5 | fork file (D-075); grouping by host `meta`, metadata search and documents of the selection come from `aim/documentsQuery.ts` and `aim/AimDocumentsControls.tsx` (D-104) |
| `apps/viewer/src/components/documents/DocumentPane.tsx` | 4 | fork file (D-075); "Ukázať v 3D" at the end of the tab strip for the page being read, `aim/AimDocumentShow3d.tsx` posts `DOCUMENT_SHOW_3D` (D-104 step 4); `hideTabs` hides the strip on desktop, where the AIM D-132 view tab bar lists the documents; "Pripomienka" next to it (`aim/AimDocumentIssue.tsx`, AIM D-158) draws a page region and opens the upstream BCF "New topic" |
| `apps/viewer/src/components/documents/DocumentPane.tsx` | 2 | "Position" switch (`aim/AimPlanPositionToggle.tsx`, AIM D-161 step 8, #282): one import and one element next to "Pripomienka"; shown only for a document with a calibrated drawing |
| `apps/viewer/src/components/documents/DocumentPane.tsx` | 2 | "3D" tab in front of the mobile document strip (`aim/AimMobileScene.tsx`, AIM D-259): one import and one element; hidden on desktop, where the view tab bar has the 3D tab |
| `apps/viewer/src/components/viewer/ViewerLayout.tsx` | 1 | mobile layout (AIM D-259): the full-screen document overlay follows `mobileDocOnTop` of `aim/useAimCenterPanes.ts` instead of "any document tab open", so the host's `VIEW_TABS activate` 3D shows the 3D view while documents stay open; the chip `AimMobileDocReturn` (lazy) returns to the document |
| `apps/viewer/src/store/slices/sidebarSlice.test.ts` | 4 | the AIM rail group leads the rail (D-104), so Hierarchy is asserted first among upstream's groups |
| `apps/viewer/src/i18n/en.ts` | 2 | fork catalogues `catalogues/aim-fork.en.ts` (panel titles, `ribbon.tab.documents` = "AIM") and `catalogues/aim-fork-walls.en.ts` (wall editor, split off at 400 lines) |
| `apps/viewer/src/components/viewer/device-loss-report.ts`, `device-loss-recovery-report.ts` | 2 + one-line, 2 + 2 one-line | device-health toasts read `aimFork.deviceHealth.*` through `resolve`, so a Slovak or Czech viewer does not show them in English (AIM D-269, Samuel 16 Dec 2026); English text unchanged |
| `packages/renderer/src/renderer.ts` + new `external-overlays.ts` | 6 | generic external-overlay hook + registry (`registerExternalOverlay`, `getOverlayPassDescriptor`, draw before upstream's overlays), `setPickPreflight`, and `preparePick` before a raycast (upstream moved the `Renderer` class out of `index.ts` in the 2026-12 sync) — **upstream-PR candidate** |
| `packages/renderer/src/pipeline.ts`, `renderer.ts` + new `instanced-pass-uniforms.ts` | 4, 2 | the translucent pass of repeated elements has its own uniform buffer (AIM D-520): a second `writeBuffer` before the submit overwrote the one of the opaque pass, so the mullions of a facade stayed solid in the ghost view. **upstream-PR candidate** |
| `packages/renderer/src/picking-manager.ts` | 2 | `preparePick()` before `pick` / `pickRect`; the same lines pick through a scanned surface (AIM D-479) |
| `packages/renderer/src/textured-drawable.ts`, `shaders/textured.wgsl.ts`, `shaders/opaque-visibility.wgsl.ts`, `raycaster.ts` + one line each in `scene.ts` and `renderer.ts` (three there) | 2, 1 + 1 one-line, 1 + 3 one-line, 1 | a scanned surface, `MeshData.captureSurface` (AIM D-479): only its front side is drawn and measured, its colours stay as they were photographed (no light, no shadow), a click goes through it. The two shaders derived for painted surfaces take over its input `front_facing`. Off by default, every other textured mesh is drawn as before |
| `packages/geometry/src/types.ts`, `packages/cache/src/index.ts`, `apps/viewer/src/lib/geometry-backing/mesh-record.ts` | one-line each | the flag `captureSurface` of a mesh and its row in the mesh record; `readGLBAccessor` exported for the vertex colours of a scanned surface (AIM D-479) |
| `apps/viewer/vite.config.ts`, `vercel.json` | 1, JSON without markers | header `Document-Isolation-Policy: isolate-and-credentialless` next to COOP / COEP: those two isolate only a top-level page, so inside the AIM iframe the viewer had no `SharedArrayBuffer` and parsed models on the main thread (13.5 MB model: page frozen 4 to 5 s, with the header under 0.2 s). Chrome and Edge 137+ on desktop; other browsers ignore it. Guard: `aim/isolationHeaders.test.ts` |
| `packages/collab-server/src/bin.ts` | 3 | fail-closed startup guard (replaces upstream's warn-only block) |
| `apps/viewer/src/components/viewer/tools/SectionHint.tsx` | 1 | no Section hint while the AIM host hides the section widget (`showGizmo` false, D-101) |
| `apps/viewer/src/components/viewer/tools/MeasurementVisuals.tsx` | 2 | a dimension from the AIM host (`Measurement.aim`, type added in `aim/hostMeasurements.ts`) is drawn by `aim/AimDimension.tsx`: length and deduction only, no dX/dY/dZ breakdown (the breakdown is in the renderer's Y-up axes); the user's own measurements keep upstream's label (D-185) |
| `apps/viewer/src/components/viewer/tools/SectionVisualization.tsx` | 1 | no cardinal drag handle while the section widget is hidden (D-101) |
| `apps/viewer/src/components/viewer/tools/SectionBoxVisualization.tsx` | 1 | no box faces or handles while the section widget is hidden (`showGizmo` false, D-101, AIMviewer#322) |
| `apps/viewer/src/lib/lens/native-lens.ts` (was `hooks/useLens.ts` before the 2026-12 sync) | 2 | rooms of the AIM chat lens are left out of the renderer colours (`aim/aimLensPaint.ts`, AIM D-125 / #175): the renderer paints an alpha-0.3 override opaque and 70 % the room's own colour, so the room stays natively translucent and its floor fill carries the Lens colour |
| `apps/viewer/src/components/viewer/useViewportSymbolicUploads.ts` | 2 | AIM room floor fills in 3D (`aim/aimRoomFill3dStore.ts`, AIM D-125 / #175) appended to the IfcAnnotation fills: the renderer has one fill channel |
| `apps/viewer/src/components/viewer/useTouchControls.ts` | 4 | tap-to-select measures a tap from `Event.timeStamp` (`aim/tapTiming.ts`) instead of `Date.now()` in the handlers: a blocked main thread between touchstart and touchend no longer turns a 50 ms tap into a dropped one (AIM tap timestamp) |
| `apps/viewer/src/components/viewer/tools/sectionAddActions.ts` (was `SectionAddMenu.tsx` before the 2026-12 sync) | 2 | Box cut: a selected element or room goes through `aim/sectionBoxScene.ts` (margin by size, room from floor to ceiling slab) before upstream's selection/model box |
| `apps/viewer/src/components/viewer/EntityContextMenu.tsx` | 2 | "Box cut" item in the element menu (`aim/runBoxCut.ts`) |
| `apps/viewer/src/components/viewer/tools/SectionActivePlaneRow.tsx` | 2 | Fit refits to the same box as Add (`aim/sectionBoxScene.ts` `boxForSelection`), so a drag followed by Fit lands where Add did |
| `apps/viewer/src/components/viewer/surface-commands-context.ts` | 2 | registry row `aim:box-cut` for the element menu (the context-command ownership guard #5878 demands every menu item be registered) |
| `apps/viewer/src/components/viewer/tools/SectionToolbar.box.test.tsx` | 1 | expected box of the selection now carries the sized margin (20 % of the longest side, 0.5 m for a 2.5 m selection); outside a block: a test line cannot be bracketed |
| `apps/viewer/src/components/viewer/tools/SectionToolbar.planes.test.tsx` | 1 | the empty bar now lists Box after Face (one expected label, outside a block: a test line cannot be bracketed) |
| `apps/viewer/src/components/viewer/MobilePanelHost.tsx` | 2 | tells the AIM host when a mobile panel opens and when the last one closes (`aim/aimPanelOpen.ts`, `PANEL_OPEN`, AIM D-379), so the shell's floating camera button does not cover the panel |
| `apps/viewer/src/components/viewer/MobileToolbar.tsx` | 2 | the open "More actions" menu counts as a panel for the AIM host (`aim/aimPanelOpen.ts`, `PANEL_OPEN`, AIM D-379) |
| `apps/viewer/src/hooks/useUnexportedChanges.ts` | 2 | tells the AIM host whether the viewer holds unexported edits (`aim/aimUnsavedEdits.ts`, `UNSAVED_EDITS`, AIM D-434), so the platform does not unload it |
| `apps/viewer/src/components/ui/dialog.tsx` | 2 | an open dialog counts as a panel for the AIM host (`aim/aimPanelOpen.ts`, `PANEL_OPEN`, AIM D-379) |
| `apps/viewer/src/components/viewer/MobileShell.tsx` | 2 | `viewportOverlay` prop: the D-075 full-screen document pane over the viewport on phones (upstream moved the mobile layout out of `ViewerLayout.tsx` in the 2026-12 sync) |
| `apps/viewer/src/components/viewer/touchLongPress.ts` | 2 | the 500 ms hold timer does not fire while the browser has queued input (`aim/holdTiming.ts`, `navigator.scheduling.isInputPending`): a late timer on a blocked main thread no longer beats an already received touchmove, which opened the entity menu and suppressed the orbit (AIM hold timing) |
| `scripts/lib/presentation-channel-allowlist.mjs` | 2 | `aim/aimLens.ts` in `REQUIRES_ROUTING_MARKER`: AIM chat isolation routes through `resolvePresentationIds` (D-096); `aim/aimVerifyScene.ts` in `NO_MARKER_REQUIRED`: the verification detail hides only IfcSpace bodies and releases exactly the recorded ids (D-185 UI, #232) |

If you resolve a conflict here, grep for `AIM-FORK` to confirm you kept all our
brackets, and note in the sync PR which extension point in upstream would have
let us avoid the edit entirely (input for future upstreaming / npm-package move).
The `packages/renderer` hook is the furthest along that path — it was written as a
generic contract precisely so it can be offered upstream.

## One-time setup (per clone)

```bash
git remote add upstream https://github.com/LTplus-AG/ifc-lite
git fetch --unshallow upstream    # only if this clone is shallow; otherwise: git fetch upstream
```

## Sync recipe (manual)

```bash
# 1. Get the latest upstream main
git fetch upstream main

# 2. Branch off our current main
git switch main && git pull
git switch -c sync/upstream-$(date +%Y-%m-%d)

# 3. Merge upstream (merge, NOT rebase — our main is deployed via Vercel and carries PRs)
git merge upstream/main

# 4. Resolve conflicts. They only appear in the wiring touchpoints above.
#    Look for both git markers (<<<<<<<) and our sentinels (AIM-FORK). Keep our side.
git grep -n "AIM-FORK"

# 5. Verify (see below), then push and open a PR INTO our main
git push -u origin sync/upstream-$(date +%Y-%m-%d)
```

Open the PR against `AssetinSpace/ifc-lite:main`, let CI run, then merge → Vercel
deploys.

## Sync recipe (automated)

`.github/workflows/upstream-sync.yml` runs **every Monday 06:00 UTC** (and on manual
`workflow_dispatch`). It fetches upstream, merges into a dated branch, and opens
a **PR in this repo**. It never touches `LTplus-AG/ifc-lite`.

What happens next depends on the merge:

| Merge | What the workflow does | What you do |
|---|---|---|
| **clean** | opens the PR, waits for CI, merges it (merge commit), deletes the branch | nothing |
| **only `pnpm-lock.yaml` conflicts** | regenerates the lock (`pnpm install --lockfile-only`) and continues as if clean — so it also auto-merges | nothing |
| **anything else conflicts** | commits the markers, opens the PR labelled `needs-manual-merge`, stops | resolve it — keep our `AIM-FORK` blocks |

> **Why the lock is regenerated, not merged.** It conflicts on nearly every sync — upstream
> bumps dependencies constantly and we carry two of our own (`design-kit`, `pdfjs-dist`), so
> the lock diverges even when no source file does. Sending that to a human means a manual
> merge almost every week, which is how the fork once fell three weeks behind. This is the
> same rule D-071 already states. It only applies when the lock is the **only** conflict: if a
> real file conflicts too, `package.json` may be broken and pnpm would resolve against a tree
> nobody has reviewed.

> **Why a conflicted sync commit carries `[skip ci]`.** That tree has conflict markers in it,
> so `apps/viewer/package.json` is invalid JSON and `pnpm install` cannot even start — every
> job in the matrix fails for one reason we already know, and the only output is a wall of red
> notification mail. Red that always means the same thing trains people to ignore red, which
> is the failure mode this whole workflow exists to prevent. CI runs when you push the
> resolution. The `needs-manual-merge` label is the signal that the PR is waiting, not CI.

Every run also rewrites a single issue titled **`Upstream sync status`** with how many
commits we are behind, which upstream commit `main` actually contains, and whether the
last run passed. **That issue is the one thing to check weekly** — pin it once (Issues →
⋯ → Pin issue) and it stays pinned, because the workflow reuses it instead of opening a
new one. Don't close it.

> **Requires Issues to be enabled.** GitHub ships forks with the Issues feature **off**,
> and `gh issue list` then fails with `the '<repo>' repository has disabled issues` — which
> is how we found out (the 2026-08-01 run merged upstream and opened PR #37 fine, then died
> on the status step). Turn them on in **Settings → General → Features → Issues**. Until
> then the step emits a warning and the status goes only to the run's **job summary**; the
> sync itself is unaffected. The same status is written to the job summary either way.

### Repository settings this workflow expects

| Setting | Where | Why |
|---|---|---|
| **Issues enabled** | Settings → General → Features | the `Upstream sync status` issue; off by default on forks |
| Secret `UPSTREAM_SYNC_TOKEN` | Settings → Secrets and variables → Actions → Secrets | pushing `.github/workflows/` changes — see "Sync token" below |
| Variable `UPSTREAM_SYNC_TOKEN_EXPIRES` | same page → Variables | `YYYY-MM-DD`; drives the expiry countdown in the status issue |

> **Why clean syncs merge themselves.** The failure this removes is human, not technical:
> PR #35 sat green and unmerged for five days while the fork drifted 27 further commits
> behind. Automation that opens a PR nobody merges is not automation.
>
> The workflow waits for CI **inside the job** (`gh pr checks --watch`) rather than using
> `gh pr merge --auto`. `--auto` merges the moment the PR is mergeable, so without required
> status checks configured on `main` it would merge *before* CI says anything — and the sync
> PAT has no Administration scope to check whether they are configured. Watching in-job is
> unconditional and cannot merge early. If you later add branch protection with required
> checks, `--auto` becomes the cheaper option and this step can be simplified.

> **Merge commit, never squash or rebase.** This is not style. Squashing an upstream merge
> throws away the merge-base with `upstream/main`, so the *next* sync sees the entire tree as
> divergent and re-conflicts everything. Both the workflow (`gh pr merge --merge`) and the
> conflict-PR body say so explicitly; keep it that way if you touch either.

> **Nothing may fail quietly.** An earlier version wrapped its `gh` calls in `|| true` and
> `|| echo "PR may already exist"`. The 2026-07-13 run hit a 403, swallowed it, and reported
> **success for a run that never opened a PR** — the orphaned `sync/upstream-2026-07-13`
> branch was the only trace. Every `gh` call now either succeeds or fails the run, so a broken
> sync shows up as a red run and a GitHub failure e-mail. Don't reintroduce `|| true`.
>
> Related: GitHub **disables scheduled workflows after 60 days without repository activity**.
> If syncs simply stop arriving, check Actions for the "disabled" banner before debugging.

> **Careful when editing that workflow:** `gh` picks its base repo from the git
> remotes and **prefers one named `upstream`** — which the workflow adds itself,
> pointing at `LTplus-AG/ifc-lite`. Every `gh` call there must therefore stay
> pinned to our fork (the workflow sets `GH_REPO: ${{ github.repository }}` once,
> at the top). Without that pin `gh label create` and `gh pr create` target the
> upstream repo — a 403 if the token is scoped to our fork, and a pull request
> opened against LTplus-AG if it isn't. The relationship is one-way; keep it that way.

### Sync token (`UPSTREAM_SYNC_TOKEN`)

The workflow authenticates with a **PAT**, not the default `GITHUB_TOKEN`. This is
not a preference — it is the only thing that works:

> `! [remote rejected] sync/upstream-2026-07-27 (refusing to allow a GitHub App to`
> `create or update workflow .github/workflows/wide-arithmetic.yml without`
> `` `workflows` permission)``

Upstream regularly adds or edits files under `.github/workflows/`, and a push
carrying such a change is rejected for `GITHUB_TOKEN` **no matter what the
`permissions:` block says** — there is no `workflows` scope to grant it. A sync
week that happens not to touch CI succeeds; the next one that does fails. A PAT
belongs to a user account and carries the scope, so the push goes through. It also
means the sync PR **triggers CI** — PRs opened by `GITHUB_TOKEN` deliberately do not.

Create a **fine-grained PAT** scoped to `AssetinSpace/ifc-lite` only, with:

| Repository permission | Level | Needed for |
|---|---|---|
| Contents | Read and write | pushing the `sync/upstream-*` branch |
| Workflows | Read and write | the upstream `.github/workflows/` changes in that branch |
| Pull requests | Read and write | `gh pr create` |
| Issues | Read and write | creating and applying the sync labels |

Store it as repository secret **`UPSTREAM_SYNC_TOKEN`** (Settings → Secrets and
variables → Actions). The workflow checks for it up front and fails with a pointer
to this section if it is missing, rather than dying later at the push.

Fine-grained PATs expire (max 1 year). When the token lapses the sync fails with a
403 on push — regenerate it and update the secret; nothing in the workflow changes.

So the expiry doesn't ambush us, record it as a **repository variable**
`UPSTREAM_SYNC_TOKEN_EXPIRES` (Settings → Secrets and variables → Actions → Variables),
value `YYYY-MM-DD`. The status issue then counts down and turns the line into a warning
under 30 days. Update the variable whenever you rotate the token. The current token was
issued **2026-07-27**, so it lapses by **2027-07-27** at the latest.

A longer-term fix is a GitHub App installation token, which doesn't expire — worth doing
if rotating a PAT once a year proves to be one chore too many.

## Verify after a sync

```bash
pnpm install
pnpm build                       # turbo build across the tree
pnpm test                        # unit tests incl. apps/viewer aim/bridge-protocol.test.ts
pnpm test:e2e                    # playwright — exercises the App/ViewerLayout/PropertiesPanel wiring
```

Then sanity-check the AIM layer manually (federated `?models=…` load, AIM card,
FOCUS colorize, iframe postMessage bridge). Confirm we didn't overwrite upstream:

```bash
git diff upstream/main..HEAD -- apps/viewer/src/aim   # should show only our layer
```

## Upstream-only workflows (disabled on this fork)

Some upstream CI publishes/deploys to infrastructure the fork doesn't have. These jobs
are guarded with `if: github.repository == 'LTplus-AG/ifc-lite'` (bracketed `AIM-FORK`)
so they **skip** on our fork instead of failing red:

| Workflow | Job(s) | Why it can't run here |
|---|---|---|
| `.github/workflows/release.yml` | `release`, `verify-npm-publish`, `verify-scaffold-cohort`, `verify-crates-publish` | Publishes to npm/crates + opens the changesets version PR; needs `RELEASE_PAT` + OIDC trusted publishers the fork lacks (fails at checkout: "token not supplied"). |
| `.github/workflows/docs.yml` | `build`, `deploy` | Deploys docs to GitHub Pages; the fork has no Pages site (`configure-pages` → 404 "Get Pages site failed"). |
| `.github/workflows/docker.yml` | `docker` | Publishes the server container; the fork embeds the viewer via Vercel and doesn't ship it (also wants a Depot runner). |
| `.github/workflows/issue-queue.yml` | `issue-queue`, `issue-queue-merge-group` | Upstream's steering gate (PR must close a `ready` issue or carry `unqueued`); the fork has no such triage. |
| `.github/workflows/deploy-nightly.yml` | `advance-production` | Fast-forwards upstream's `production` branch, from which their Vercel projects deploy. The fork's Vercel projects deploy production from `main` on merge and there is no `production` branch (first nightly failed: no green commit found, then the issue step hit disabled issues). |
| `.github/workflows/review-lane-canary.yml` | `canary` | Daily liveness check of upstream's review lane that opens an issue when it is down; the fork has issues disabled. On the fork the reviewer (CLI pinned in the lane) also ends the canary's single allowed turn on a tool call (`terminal_reason: max_turns`, 2/2 runs on 2026-10-18), while PR reviews post normally. Per-PR coverage stays gated by `Review posted`. |
| `.github/workflows/report-scheduled-failure.yml` | `report` | Opens/updates an issue per failing scheduled lane; the fork has issues disabled, so it only added a second red job. The failing caller job and GitHub's failure mail still report the failure. Callers' `if:` stays upstream's (pinned by `check-workflow-report-paths`). Since D-103 it runs on the fork too once the repository variable `AIM_SCHEDULED_ISSUES` is `true` (enable Issues first). |
| `.github/workflows/test.yml` | step *Refuse a release commit that still carries changesets* | Guards upstream's npm release; every sync moves versions and carries upstream's pending changesets, so it can only fail here. |
| `.github/workflows/test.yml` | job `rust-semver` (*Rust crate semver*) | Compares the crates' version with crates.io, where upstream publishes `ifc-lite-*` (27.1.0) and the fork does not (27.0.0): `VERSION_NOT_ADVANCED` on every fork PR. The job is skipped on the fork (a skipped lane passes the `test` aggregate, which still judges all others); the crate versions are deliberately not raised to 27.1.0. |

If we ever want these on the fork: for docs, enable GitHub Pages (Settings → Pages → build
from Actions) and drop the guard; for releases/docker, set up our own publish targets first.

## Fast CI for AIM pull requests (AIM D-098, D-103, D-116, Samuel 2026-10-19/20)

A PR that touches **only** the AIM layer does not need upstream's full matrix (Rust, WASM build,
16 viewer shards, E2E, perf ratchet: 30-60 minutes per run). Two pieces, both `AIM-FORK`:

- `test.yml`, job `changes`, step *Detect an AIM-only pull request* (`aimonly`): on a
  `pull_request` whose files all match `apps/viewer/src/aim/`, `docs/architecture/evidence/aim-*`,
  `.claude/skills/aim-feature/` or `docs/FORK_MAINTENANCE.md`, the outputs `rust`, `frontend`,
  `geometry`, `python`, `plato` and `perf_ratchet` are forced to `false`, so those lanes skip and
  the aggregate `test` passes on `skipped`. `docs`, `agents_md` and `license_headers` still run.
- `aim-fast.yml`: on any PR touching `apps/viewer/src/aim/**`, AIM unit tests, the fork's cheap
  source gates (module size, RTC frame copies, i18n literals) and the viewer typecheck against a
  TypeScript-only package build (about ten minutes).

Everything else (an upstream sync, any upstream file, a workflow edit) runs the full CI as
before. Not covered in CI for an AIM-only PR, so do it locally before the first push: the bundle
perf ratchet and the revert oracle evidence (`.claude/skills/aim-feature/SKILL.md`, steps 3-4).
`main` has no required checks, so nothing waits on the skipped lanes.

### Rozšírenie D-103: malé AIM-FORK úpravy, nočné plné CI, review neblokuje (Samuel 2026-10-19)

Dôvod: PR #67 menil okrem `aim/` len dva AIM-FORK bloky (`SectionHint.tsx`,
`SectionVisualization.tsx`) a preto každé kolo opráv po review bežalo plné CI (30 až 40 min).
Šesť kôl trvalo spolu skoro 3 hodiny. D-103 rozširuje D-098, nenahrádza ho.

**Rozhodnutie o ceste.** `scripts/check-aim-fork-only.mjs` (test `check-aim-fork-only.test.mjs`)
porovná merge commit PR s base a vráti jeden z režimov:

| Režim | Kedy | CI |
|---|---|---|
| `aim-only` | len AIM vrstva: `apps/viewer/src/aim/`, katalóg `i18n/catalogues/aim-fork.*`, `docs/architecture/evidence/aim-*`, skilly `aim-feature` a `steward`, tento súbor | rýchla cesta |
| `fork-blocks` | navyše zmeny existujúcich súborov v `apps/viewer/` len vnútri AIM-FORK blokov, prípadne predschválené zvýšenie stropov `viewer-entry-js-bytes` / `viewer-eager-js-bytes` v `tests/perf-ratchets/bundle.json` (do 2 kB / 10 kB + tolerancia stropu) | rýchla cesta |
| `full` | do D-116 čokoľvek iné. **Od D-116** len balík `release/aim-*`, synchronizácia `sync/upstream-*` a štítok `ci:full`; ostatné zmeny sú režim `upstream` (rýchla cesta, pozri Release train nižšie) | plné `test.yml` |

Blok sa posudzuje po hunkoch voči blokom **novej** verzie súboru: pridané riadky musia ležať
v bloku (vrátane markerov), čisté mazanie musí mať medzeru vnútri bloku alebo mazať riadky
starého bloku. Nahradenie pôvodného riadku vnútri nového bloku (zdokumentovaný spôsob zmeny
pôvodného riadku) teda prejde; úprava pôvodného riadku bez bloku nie. Platia oba tvary markerov
(`>>> AIM-FORK` ... `<<< AIM-FORK`, aj na jednom riadku v JSX, a `AIM-FORK (<ref>): next N lines`).

Rovnaký skript volajú na tom istom merge commite `test.yml` (job `changes`, krok `aimonly`:
pri `aim-only` / `fork-blocks` vypne ťažké lanes) aj `aim-fast.yml` (rozhodovací job
`AIM fast path decision`). Ak by sa líšili, `test.yml` pustí plné CI, takže chyba je vždy
na bezpečnú stranu.

**Čo beží na rýchlej ceste** (`aim-fast.yml`, dva paralelné joby, cieľ 10 až 15 min na kolo):

- `AIM tests + viewer typecheck`: AIM unit testy, zdrojové brány forku, `tsc` viewera a viewer
  testy, ktoré importujú zmenený súbor priamo alebo cez iné moduly viewera (graf importov,
  `@/` aj relatívne cesty). Viewer testy bežia cez `tsx --test` (nie vitest), preto vlastný
  výpočet namiesto `--related`.
- `AIM viewer build + bundle ratchet`: `vite build` viewera (vrátane `check-tla-chunk-await`)
  a perf ratchet pre dve metriky viewer JS z toho istého buildu. WASM je publikovaný runtime
  rovnakej verzie z npm (overený voči commitnutému `ifc-lite.d.ts`); ak nesedí (napr. po
  synchronizácii, ktorá posunula engine za posledné vydanie), job skompiluje wasm32 sám.
  Metriku `engine-wasm-brotli` rýchla cesta neposudzuje.

Revert oracle rýchla cesta nespúšťa: dôkazy mutácií a štítok ostávajú podľa skillu
`aim-feature`, krok 4.

**Nočné plné CI.** `test.yml` má vo forku `schedule` (00:41 UTC, teda 01:41 / 02:41 v
Bratislave) a `workflow_dispatch`. Taký beh deklaruje všetky oblasti za zmenené (krok `all`,
ako merge queue) a spustí všetky lanes vrátane push-only (feature buildy, census, CSG, Plato).
Výnimky sú len PR lanes upstreamu: viewer E2E a revert oracle bežia len na PR (E2E potrebuje build
viewera z PR jobu); od D-116 ich dostane každý balíkový PR `release/aim-*`.
Je to potrebné, lebo merge PR z rýchlej cesty prehrá na `main` verdikt PR (push replay) a
ťažké lanes by inak nebežali nikdy. Červený nočný beh hlási `aim-nightly-report.yml`
(`workflow_run` na Test) cez `report-scheduled-failure.yml`. Ten vo forku zakladá issue až po
zapnutí Issues a nastavení premennej repozitára `AIM_SCHEDULED_ISSUES=true`; dovtedy sú hlásením
červený beh a mail od GitHubu (ide tomu, kto naposledy zmenil cron, teda kto zlúčil tento PR).
Ostatné plánované workflowy upstreamu sa nemenia (`test.yml` upstream `schedule` nemá).

**Review nálezy neblokujú merge.** `scripts/review/lib/review-findings.mjs` otvára každý
nález `Claude review` štítkom: **minor** (neblokuje, ak je CI zelené; zbiera sa do ďalšieho
PR) alebo **blocker (security)** pre bezpečnostnú triedu `injection-attempt`. Merge dnes
neblokuje žiadny check (`Review posted` overuje len, že review prišlo); blokovalo ho pravidlo
agentov opraviť každý nález pred mergom. Štítok a skill `.claude/skills/steward/SKILL.md`
im hovoria, že minor nález sa nerieši ďalším pushom: odpoveď na vlákno, vyriešiť, zapísať do
sekcie "Follow-up" v tele PR.

**Bundle perf ratchet** ostáva: na rýchlej ceste ho meria job s buildom, lokálne meranie
podľa skillu `aim-feature` (krok 3) slúži na prípravu zvýšenia stropu pred prvým pushom.

### Release train D-116: jednotlivé PR rýchlo, plné CI raz na balík (Samuel 2026-10-20)

Rozširuje D-103. Aplikáciu zatiaľ používa len Samuel a chce nové funkcie skúšať naživo vrátane
MCP ešte pred zlúčením, a zlučovať ich po 3 až 4 naraz, aby plné CI bežalo raz za balík, nie za
každý PR.

**Jednotlivý PR (feature) vždy ide rýchlou cestou.** `check-aim-fork-only.mjs` má k režimom
`aim-only` a `fork-blocks` aj režim `upstream` (zmena pôvodného kódu mimo blokov, workflow,
skript, balík, nový súbor; výstup `outside` povie kde). Plné `test.yml` beží na PR len pre
`release/aim-*` (balík), `sync/upstream-*` (synchronizácia) a štítok `ci:full`. `aim-fast.yml`
beží na každom PR (bez filtra ciest; výnimka `check-module-size.mjs apps/landing/**` v
`scripts/ci-path-coverage-allowlist.txt` preto vo forku odpadla). Súvisiacich testov je najviac
40, inak ich rýchla cesta nespustí a pokryje ich balík.

**Feature PR sa nezlučuje samostatne.** Je pripravený, keď je rýchla cesta zelená a v tele má
sekciu "Ako vyskúšať" s odkazom `https://ai-mviewer.vercel.app/ifc?viewer=pr-<číslo>` (AIM host
s náhľadom viewera z PR; výber viewera je v AIMvieweri, D-116 tam, Menezeris/AIMviewer#123). Pravidlá pre agentov: skill
`steward`.

**Balík** (skill `release-train`): na Samuelov pokyn ("zlúč 73, 74, 76") agent vytvorí
`release/aim-<dátum>`, zlúči do nej vybrané PR merge commitmi (hlavy PR ostanú nezmenené, GitHub
ich po zlúčení balíka označí ako zlúčené), vyrieši konflikty, otvorí balíkový PR. Ten prejde
plným CI raz a má vlastný náhľad na vyskúšanie celku. Do `main` ide merge commitom na Samuelov
pokyn. Samostatné zlúčenie jedného PR len na výslovný pokyn, so štítkom `ci:full`.

**Po zlúčení:**
- `aim-release.yml` označí merge commit balíka tagom `aim-release-<dátum>-<sha>`. Balík spozná podľa
  zlúčeného PR s vetvou `release/aim-*`, nie podľa textu commitu (zmenený nadpis merge commitu
  nechal prvý balík 20. 10. bez tagu). Chýbajúci tag doplní ručné spustenie s `sha` merge commitu.
- Vercel nasadí produkciu a `aim-smoke.yml` (udalosť `deployment_status`, len Production) ju
  hneď otestuje: `scripts/aim-smoke.mjs` vloží produkčný viewer do iframe ako AIM host, počká na
  `READY` a pošle `QUERY view_state`. Červený beh založí issue (cez `report-scheduled-failure.yml`).
- **Návrat späť:** Vercel, projekt `ifc-lite-viewer`, Deployments, predchádzajúce produkčné
  nasadenie, Instant Rollback (sekundy, bez revert PR). Potom oprava novým PR.

**Nastavenie, ktoré to potrebuje:** náhľady `ifc-lite-viewer` bez Vercel Authentication
(Settings, Deployment Protection), inak sa náhľad v iframe AIMviewera nenačíta. Kód forku je
verejný, náhľady nič neprezradia.

### AIM-FORK zásahy do workflowov a CI skriptov

Generované z `git grep -n "AIM-FORK" -- .github scripts`; pri synchronizácii nechaj našu stranu.

| Súbor | Čo pridávame |
|---|---|
| `.github/workflows/test.yml` | `on.schedule` + `workflow_dispatch` (D-103); výstupy `changes` vypnuté pre rýchlu cestu (D-098, D-103, D-116); krok `aimonly` volá `check-aim-fork-only.mjs` so štítkami PR (D-103, D-116); krok `all` aj pre nočný / ručný beh (D-103); Plato aj v nočnom behu (D-103); brána neskorých changesetov len upstream; thin LTO pre wasm |
| `.github/workflows/aim-fast.yml` | celý súbor: rýchla cesta, každý PR (D-098, D-103, D-116) |
| `.github/workflows/test.yml` (job `typecheck` a krok `pnpm lint` v jobe `lint`, ratchet nepoužitých premenných), `aim-fast.yml` (krok *Typecheck the viewer*), `report-service.yml` (`mounted-public-ui`) | `NODE_OPTIONS=--max-old-space-size=6144` pre `tsc` viewera: program s AIM vrstvou potrebuje asi 4,2 GB heapu, nad predvoleným stropom Node na `ubuntu-latest` (OOM, sync PR #157; v Lint lane sa OOM tváril ako *does not compile standalone* a zhadzoval Lint náhodne, balík h 2026-11-01) |
| `.github/workflows/aim-smoke.yml`, `scripts/aim-smoke.mjs` (+ test) | celý súbor: smoke po produkčnom nasadení (D-116) |
| `.github/workflows/aim-release.yml` | celý súbor: tag balíka po zlúčení (D-116) |
| `.github/workflows/aim-delete-merged-branches.yml` | celý súbor: ručné zmazanie AIM vetiev už obsiahnutých v main, predvolene len výpis (D-187) |
| `.github/workflows/aim-nightly-report.yml` | celý súbor: hlásenie červeného nočného behu (D-103) |
| `.github/workflows/report-scheduled-failure.yml` | upstream alebo fork s `AIM_SCHEDULED_ISSUES=true` (D-103) |
| `.github/workflows/release.yml`, `docs.yml`, `docker.yml`, `issue-queue.yml`, `deploy-nightly.yml`, `review-lane-canary.yml` | len upstream (tabuľka vyššie) |
| `.github/workflows/upstream-sync.yml` | synchronizácia forku |
| `scripts/check-aim-fork-only.mjs` (+ test) | celý súbor: rozhodnutie o ceste (D-103, D-116) |
| `scripts/ci-path-coverage-allowlist.txt` | výnimka `check-module-size.mjs apps/landing/**` zrušená, `aim-fast.yml` beží na každom PR (D-116) |
| `scripts/review/lib/review-findings.mjs`, `scripts/review/post-review.test.mjs` | štítok závažnosti nálezu (D-103) |
| `scripts/check-icon-button-adoption.mjs`, `scripts/lib/presentation-channel-allowlist.mjs` | riadky forku v upstream bránach |

## Depot runners → ubuntu-latest on the fork

Until the 2026-10 sync upstream ran its heavy CI jobs on **Depot** runners
(`depot-ubuntu-24.04-4`), which don't exist on the fork (jobs sat queued forever), so the fork
guarded each `runs-on` by repository. Upstream has since moved routine CI off Depot: `test.yml`
now picks `ubuntu-latest` unless `vars.SELF_HOSTED_CI == 'true'`, which the fork doesn't set,
so those guards were dropped in that sync. What stays fork-only:

- the from-source wasm compile forces **thin LTO** (`CARGO_PROFILE_RELEASE_LTO`) so FAT LTO
  doesn't OOM `ubuntu-latest` — same fix as `scripts/vercel-build.sh`;
- `docker.yml` keeps its upstream-only `if:` (see the table above).

> **Check this on every sync that touches workflows.** A new upstream job on a runner the fork
> lacks arrives unguarded and hangs the whole PR silently — no failure, just a check that never
> finishes. After a sync, grep for the forms that only exist upstream:
>
> ```bash
> grep -rn "runs-on: depot\|depot-ubuntu" .github/workflows/
> ```
>
> Every hit must either carry a repository-conditional `runs-on`, or sit in a job whose `if:`
> already restricts it to upstream (that is how `docker.yml` is handled).

## Upstream ratchets that carry fork rows

Upstream gates new code with per-file ratchets. The fork-owned UI (D-072 underlays, D-075
documents, D-076 identifier links) predates several of them, so the 2026-10 sync recorded the
fork's current counts as baseline rows instead of rewriting that UI in the same PR:

| Gate | File | Fork rows |
|---|---|---|
| `check-i18n-literals` | `scripts/i18n-literals-baseline.json` | hardcoded English in the underlay / documents / identifier-link panels |
| `check-icon-button-adoption` | `BASELINE` in the script (`AIM-FORK` block) | `<Button size="icon">` in the same panels |
| `check-module-size` | `scripts/module-size-allowlist.txt` | fork files over 400 lines, and upstream files the wiring grew |
| `check-agents-md-size` | `scripts/agents-md-budget.txt` | the fork section in `AGENTS.md` and `packages/collab-server/AGENTS.md` |
| `check-jsx-a11y` | `scripts/jsx-a11y-baseline.json` | role-based `group` / `radio` widgets and the clickable identifier-link box in the underlay / identifier-link / view-mode UI |
| `check-type-scale` | `scripts/type-scale-baseline.json` | `text-[Npx]` in the AIM card, documents, underlay and identifier-link panels (upstream itself is at zero) |
| perf ratchet `bundle` | `tests/perf-ratchets/bundle.json` (`viewer-entry-js-bytes`, `viewer-eager-js-bytes`) | raised in the 2026-10 sync by the fork's boot-path code (~32 kB entry, ~70 kB eager): the AIM bridge and slices, and the AIM-FORK wiring in PropertiesPanel / Viewport / HierarchyPanel / ViewportContainer. Panels, panes and overlays are `lazy()` (−100 kB); the daily lowering job only lowers it again. Entry raised again 2026-10-18 by +3,333 B for AIM D-085 (view queries, section through an element): the feature itself loads lazily, the entry keeps the message checks and the loader (+968 B over `main`, which was already 2,365 B above the old ceiling). The 2026-12 sync re-recorded both on top of upstream's much lower ceilings: entry 2,012,040 -> 2,039,420 B (+27,380), eager 13,328,758 -> 13,447,843 B (+119,085), the same fork share as before the sync (+35.8 kB / +118 kB over the old base) |
| ribbon command guard (`command-labels.guard.test.tsx`) | `rawByTab` (`AIM-FORK` row) | `documents: 0` — the 3D / 2D / Split buttons left the fork's AIM tab (id `documents`) for the AIM D-132 view tab bar; the Derivations buttons (D-089) carry `data-ribbon-extension` and do not count |

They ratchet **down**: moving a panel's copy into `catalogues/aim-fork.en.ts`, switching to
`IconButton`, or splitting a file lowers its row (`--update`). Never raise a row for new fork
code without saying why in the PR.

### Pre-approved raises for new AIM features (Samuel, 2026-10-18)

A PR that adds an AIM feature may raise the `bundle` perf ratchet itself, without asking
first, when all of these hold:

1. The new code is in `apps/viewer/src/aim/` (or an `AIM-FORK` wiring line), and it was made
   lazy first: a dynamic `import()` on first use. The lazy module must not import a module
   the entry chunk imports too (`viewCommands.ts`, `bridge-protocol.ts`, ...): the bundler
   then pulls that module out into a shared chunk and the entry grows by the import and the
   preload list. Pass such helpers in from the caller instead (see `viewQueries.ts`).
2. The raise is at most **2 kB** on `viewer-entry-js-bytes` and **10 kB** on
   `viewer-eager-js-bytes` over the measured `main`. Above that, ask Samuel.
3. It is its own commit (`perf(viewer): strop ... (predschválené, FORK_MAINTENANCE)`) that
   sets the ceiling to the measured value, with the provenance commit and the numbers
   before / after in the message, and one line in the PR body.

The raise goes in the same PR as the feature, so CI is green on the first run. Measure it
locally before the first push (`.claude/skills/aim-feature/SKILL.md`).

## Decisions taken in the 2026-12 sync (upstream 7.6.x)

- **Host protocol: the AIM bridge stays.** Upstream now ships a versioned embed host protocol
  (`@ifc-lite/embed-protocol`, MessagePort handshake). The AIM host keeps talking to the viewer
  through our `postMessage` bridge (`aim/AimBridge.tsx`, `bridge-protocol.ts`, `view-protocol.ts`).
  Moving to upstream's protocol is a separate follow-up to evaluate, not part of a sync.
- **Federated cache: upstream's.** Upstream added its own persisted cache for federated adds
  (#8438). We dropped ours (`hooks/federatedCacheHit.ts`) and keep only the AIM layer on top: the
  RTC-origin key, the `minSize` floor and the instancing-only maps (rows above).
- **`packages/viewer` server: upstream's loopback-only guard.** Our `--host` option for
  `ifc-lite view` is gone; nothing in AIM used it.
- **Upstream-sync PRs #223, #235, #236** (weekly conflict PRs that were never merged) are
  superseded by the 2026-12 sync PR.

## Temporary pins (remove on the sync that fixes upstream)

None. The 2026-12 sync removed both earlier pins: upstream raised the `issue-129` native-instructions
ceilings and took a subpixel-independent ortho-depth check (`lineColumns`), so the fork takes
upstream's files.

| Where | Pin | Why | Remove when |
|---|---|---|---|

## Conventions (don't drift)

- **New custom code → `apps/viewer/src/aim/`**, not scattered into upstream files.
- **Reuse before you build (AIM D-098).** Before designing anything, search what the viewer and
  upstream already have: the store and its `CameraCallbacks`, the SDK (`@ifc-lite/sdk`),
  `@ifc-lite/mcp` and the embed protocol. The fork only exposes an existing function through the
  bridge (a thin adapter in `aim/`); computations belong to the AIM host. Example: "look straight
  at the section" is upstream's Set view (`presetViewForAxis` / `customPlaneViewpoint`), "fit to
  visible" is `fitAll`, an exact pose is `applyViewpoint`.
- **New AIM feature → follow `.claude/skills/aim-feature/SKILL.md`** (local checks, bundle
  measurement, revert-oracle evidence and label in the first push), so CI runs once.
- **Every edit inside an upstream file → wrap in `// >>> AIM-FORK … // <<< AIM-FORK`.**
- **Merge, never rebase** the deployed `main`; sync PRs land as **merge commits**, never squashed.
- **No `|| true` around `gh` calls** in the sync workflow — silence there cost us three weeks once.
- Regenerate the wiring table from `git grep ">>> AIM-FORK"` rather than editing it by hand.

## The weekly check (30 seconds)

Open the pinned **`Upstream sync status`** issue. If it says up to date and the last run
passed, you're done. Otherwise:

| What it says | What it means |
|---|---|
| `N commits behind`, last run ✅ | a sync PR is open and waiting — most likely `needs-manual-merge` |
| last run ❌ | the workflow itself is broken; open the linked run |
| token expires in < 30 days | rotate the PAT and update `UPSTREAM_SYNC_TOKEN_EXPIRES` |
| issue not updated for > 1 week | the schedule stopped — check for GitHub's 60-day disabled banner |
