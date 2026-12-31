/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Czech (AIM D-269). Partial for now: the most visible features are translated and every other
 * message falls back to English per key, which the viewer supports for any locale file (README "Adding a locale").
 * One file per feature catalogue under `cs/`, like the shipped locales.
 */
import type { Catalogue } from '../registry';
import { aimForkCs } from './cs/aim-fork'; // AIM-FORK: this line, fork-only strings (catalogues/aim-fork.en.ts)
import { aimForkWallsCs } from './cs/aim-fork-walls'; // AIM-FORK: this line, wall editor strings (catalogues/aim-fork-walls.en.ts)
import { aimForkCheckCs } from './cs/aim-fork-check'; // AIM-FORK: this line, check of the agent's model (catalogues/aim-fork-check.en.ts)
import { aimForkRealityCs } from './cs/aim-fork-reality'; // AIM-FORK: this line, the layer Reality (catalogues/aim-fork-reality.en.ts)
import { aimForkScansCs } from './cs/aim-fork-scans'; // AIM-FORK: this line, LiDAR scans over the model (catalogues/aim-fork-scans.en.ts)
import { aimForkPlan2dCs } from './cs/aim-fork-plan2d'; // AIM-FORK: this line, the 3D | 2D switch (catalogues/aim-fork-plan2d.en.ts)
import { aimForkDraftsCs } from './cs/aim-fork-drafts'; // AIM-FORK: this line, drafts of the AI (catalogues/aim-fork-drafts.en.ts)
import { panelNamesCs } from './cs/_panel-names';
import { activityTrayCs } from './cs/activity-tray';
import { bcfCs } from './cs/bcf';
import { commandsCs } from './cs/commands';
import { documentMenuCs } from './cs/document-menu';
import { hierarchyCs } from './cs/hierarchy';
import { keyboardShortcutsCs } from './cs/keyboard-shortcuts';
import { listsCs } from './cs/lists';
import { measureCs } from './cs/measure';
import { modelWorkspaceCs } from './cs/model-workspace';
import { panelNoModelCs } from './cs/panel-no-model';
import { propertiesCs } from './cs/properties';
import { propertiesPanelCs } from './cs/properties-panel';
import { propertiesSelectionCs } from './cs/properties-selection';
import { ribbonToolbarCs } from './cs/ribbon-toolbar';
import { sceneActionsCs } from './cs/scene-actions';
import { searchFiltersCs } from './cs/search-filters';
import { searchModalCs } from './cs/search-modal';
import { sectionPlanesCs } from './cs/section-planes';
import { sectionToolCs } from './cs/section-tool';
import { settingsCs } from './cs/settings';
import { sharedCommandsCs } from './cs/shared-commands';
import { shellChromeCs } from './cs/shell-chrome';
import { storeyContextCs } from './cs/storey-context';
import { viewerShellCs } from './cs/viewer-shell';
import { viewportLightingCs } from './cs/viewport-lighting';
import { visibilityReasonsCs } from './cs/visibility-reasons';
import { webgpuTroubleshootingCs } from './cs/webgpu-troubleshooting';

export default {
  ...panelNamesCs,
  ...activityTrayCs,
  ...bcfCs,
  ...commandsCs,
  ...documentMenuCs,
  ...hierarchyCs,
  ...keyboardShortcutsCs,
  ...listsCs,
  ...measureCs,
  ...modelWorkspaceCs,
  ...panelNoModelCs,
  ...propertiesCs,
  ...propertiesPanelCs,
  ...propertiesSelectionCs,
  ...ribbonToolbarCs,
  ...sceneActionsCs,
  ...searchFiltersCs,
  ...searchModalCs,
  ...sectionPlanesCs,
  ...sectionToolCs,
  ...settingsCs,
  ...sharedCommandsCs,
  ...shellChromeCs,
  ...storeyContextCs,
  ...viewerShellCs,
  ...viewportLightingCs,
  ...visibilityReasonsCs,
  ...webgpuTroubleshootingCs,
  ...aimForkCs, // AIM-FORK: this line
  ...aimForkWallsCs, // AIM-FORK: this line
  ...aimForkCheckCs, // AIM-FORK: this line
  ...aimForkRealityCs, // AIM-FORK: this line
  ...aimForkScansCs, // AIM-FORK: this line
  ...aimForkPlan2dCs, // AIM-FORK: this line
  ...aimForkDraftsCs, // AIM-FORK: this line
} satisfies Catalogue;
