/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { LazyTranslationKey } from './lazy-catalogues';
import type { reviewWorkspaceEn } from './catalogues/review-workspace.en';
import type { TranslationValue } from './types';
import type { semanticAssistEn } from './catalogues/semantic-assist.en';
import type { landXmlGeorefAssumptionsEn } from './catalogues/landxml-georef-assumptions.en';
import type { ifcFederationAssumptionsEn } from './catalogues/ifc-federation-assumptions.en';
import type { renderPanelEn } from './catalogues/render-panel.en';
import { productEditorEn } from './catalogues/product-editor.en';
import type { ifcrenderEn } from './catalogues/ifcrender.en';
import { pack01En } from './catalogues/pack-01.en';
import { pack02En } from './catalogues/pack-02.en';
import { pack03En } from './catalogues/pack-03.en';
import { pack04En } from './catalogues/pack-04.en';
import { pack05En } from './catalogues/pack-05.en';
import { pack06En } from './catalogues/pack-06.en';
import { sharedCommandsEn } from './catalogues/shared-commands.en';
import { commandPaletteEn } from './catalogues/command-palette.en';
import { pack07En } from './catalogues/pack-07.en';
import { filterGroupsEn } from './catalogues/filter-groups.en';
<<<<<<< HEAD
import { customGroupingEn } from './catalogues/custom-grouping.en';
import { filterOperatorsEn } from './catalogues/filter-operators.en';
import { documentEn } from './catalogues/document.en';
import { documentMenuEn } from './catalogues/document-menu.en';
import { drawingUnderlayEn } from './catalogues/drawing-underlay.en';
import { hierarchyEn } from './catalogues/hierarchy.en';
import { idsPanelEn } from './catalogues/ids-panel.en';
import { idsStudioEn } from './catalogues/ids-studio.en';
// >>> AIM-FORK: fork-only panel strings (D-072, D-075)
import { aimForkEn } from './catalogues/aim-fork.en';
// <<< AIM-FORK
import { validationEditorEn } from './catalogues/validation-editor.en';
import { validationPanelEn } from './catalogues/validation-panel.en';
import { manualValidationEn } from './catalogues/manual-validation.en';
import { flowPanelEn } from './catalogues/flow-panel.en';
import { keyboardShortcutsEn } from './catalogues/keyboard-shortcuts.en';
import { settingsEn } from './catalogues/settings.en';
import { layersPanelEn } from './catalogues/layers-panel.en';
import { landXmlEn } from './catalogues/landxml.en';
import { landXmlTerrainExportEn } from './catalogues/landxml-terrain-export.en';
import { rhinoExportEn } from './catalogues/rhino-export.en';
import { terrainImageryEn } from './catalogues/terrain-imagery.en';
import { siteContextEn } from './catalogues/site-context.en';
import { floodCheckEn } from './catalogues/flood-check.en';
import { lensPanelEn } from './catalogues/lens-panel.en';
import { propertyEditorEn } from './catalogues/property-editor.en';
import { placementPanelEn } from './catalogues/placement-panel.en';
import { repositionPanelEn } from './catalogues/reposition-panel.en';
import { listsEn } from './catalogues/lists.en';
import { mcpEn } from './catalogues/mcp.en';
import { mcpPlaygroundEn } from './catalogues/mcp-playground.en';
import { measureEn } from './catalogues/measure.en';
import { mutationPermissionEn } from './catalogues/mutation-permission.en';
import { mergeLayersBannerEn } from './catalogues/merge-layers-banner.en';
import { miscPanelsBEn } from './catalogues/misc-panels-b.en';
import { miscPanelsAEn } from './catalogues/misc-panels-a.en';
=======
import { pack08En } from './catalogues/pack-08.en';
import { chartsEn } from './catalogues/charts.en';
import { pack09En } from './catalogues/pack-09.en';
import { clashGroupsEn } from './catalogues/clash-groups.en';
import { pack10En } from './catalogues/pack-10.en';
import { pack11En } from './catalogues/pack-11.en';
import { pack12En } from './catalogues/pack-12.en';
import { pack13En } from './catalogues/pack-13.en';
import { pack14En } from './catalogues/pack-14.en';
import { pack15En } from './catalogues/pack-15.en';
import { storeyManagerEn } from './catalogues/storey-manager.en';
import { lcaPanelEn } from './catalogues/lca-panel.en';
import { pack16En } from './catalogues/pack-16.en';
import { pack17En } from './catalogues/pack-17.en';
import { pack18En } from './catalogues/pack-18.en';
>>>>>>> upstream/main
import { propertiesEn } from './catalogues/properties.en';
import { pack19En } from './catalogues/pack-19.en';
import { sweptDiskInspectionEn } from './catalogues/swept-disk-inspection.en';
import { extrusionInspectionEn } from './catalogues/extrusion-inspection.en';
import { pack20En } from './catalogues/pack-20.en';
import { pack21En } from './catalogues/pack-21.en';
import { appearanceWorkflowsEn } from './catalogues/appearance-workflows.en';
import { pack22En } from './catalogues/pack-22.en';
import { pack23En } from './catalogues/pack-23.en';
import { pack24En } from './catalogues/pack-24.en';
import { pack25En } from './catalogues/pack-25.en';
import { validationEditorEn } from './catalogues/validation-editor.en';
import { pack26En } from './catalogues/pack-26.en';
import { pack27En } from './catalogues/pack-27.en';
import { pack28En } from './catalogues/pack-28.en';
import { clashGroupApplyEn } from './catalogues/clash-group-apply.en';
import { pack29En } from './catalogues/pack-29.en';
import { assistantReuseEn } from './catalogues/assistant-reuse.en';
import { pack30En } from './catalogues/pack-30.en';
import { pack31En } from './catalogues/pack-31.en';
import { pack32En } from './catalogues/pack-32.en';
import { pack33En } from './catalogues/pack-33.en';
import { bcfDraftsEn } from './catalogues/bcf-drafts.en';
import { pack34En } from './catalogues/pack-34.en';
import { searchModalEn } from './catalogues/search-modal.en';
import { searchFiltersEn } from './catalogues/search-filters.en';
import { visibilityReasonsEn } from './catalogues/visibility-reasons.en';
import { pack35En } from './catalogues/pack-35.en';
import { pack36En } from './catalogues/pack-36.en';
import { pack37En } from './catalogues/pack-37.en';
import { miscPanelsBEn } from './catalogues/misc-panels-b.en';
import { pack38En } from './catalogues/pack-38.en';
import { pack39En } from './catalogues/pack-39.en';
import { pack40En } from './catalogues/pack-40.en';
import { unboundedStreamingEn } from './catalogues/unbounded-streaming.en';

/** English is assembled from feature catalogues so no locale becomes a monolith. */
export const en = {
  ...productEditorEn,
  ...pack01En,
  ...pack02En,
  'reviewWorkspace.title': 'Review',
  ...pack03En,
  ...pack04En,
  ...pack05En,
  ...pack06En,
  ...sharedCommandsEn,
  ...commandPaletteEn,
  ...pack07En,
  ...filterGroupsEn,
  ...pack08En,
  ...chartsEn,
  ...pack09En,
  ...clashGroupsEn,
  ...pack10En,
  ...pack11En,
  ...pack12En,
  ...pack13En,
  ...pack14En,
  ...pack15En,
  ...storeyManagerEn,
  ...lcaPanelEn,
  ...pack16En,
  ...pack17En,
  ...pack18En,
  ...propertiesEn,
  ...pack19En,
  ...sweptDiskInspectionEn,
  ...extrusionInspectionEn,
  ...pack20En,
  ...pack21En,
  ...appearanceWorkflowsEn,
  ...pack22En,
  ...pack23En,
  ...pack24En,
  ...pack25En,
  ...validationEditorEn,
  ...pack26En,
  ...pack27En,
  ...pack28En,
  ...clashGroupApplyEn,
  ...pack29En,
  ...assistantReuseEn,
  ...pack30En,
  ...pack31En,
  ...pack32En,
  ...pack33En,
  ...bcfDraftsEn,
  ...pack34En,
  ...searchModalEn,
  ...searchFiltersEn,
  ...visibilityReasonsEn,
  ...pack35En,
  ...pack36En,
  ...pack37En,
  ...miscPanelsBEn,
<<<<<<< HEAD
  ...viewportLightingEn,
  ...miscPanelsAEn,
  ...deviationStatsEn,
  ...scanToBimEn,
  ...sheetsPdfEn,
  ...spaceEnvelopeEn,
  ...idsStudioEn,
  // >>> AIM-FORK: fork-only panel strings
  ...aimForkEn,
  // <<< AIM-FORK
=======
  ...pack38En,
  ...pack39En,
  ...pack40En,
  ...unboundedStreamingEn,
>>>>>>> upstream/main
} as const;

/** Strings that load with the panels that use them (see `registerEnglish`); their keys are typed here, their text is not in the eager bundle. */
type LazyEnglish = typeof semanticAssistEn & typeof landXmlGeorefAssumptionsEn & typeof ifcFederationAssumptionsEn & typeof renderPanelEn & typeof ifcrenderEn;
export type TranslationKey = keyof typeof en | keyof LazyEnglish | LazyTranslationKey | keyof typeof reviewWorkspaceEn;
/** The live English catalogue: `en` plus whatever lazy catalogues have registered. */
export const englishCatalogue: Partial<Record<TranslationKey, TranslationValue>> = en;
