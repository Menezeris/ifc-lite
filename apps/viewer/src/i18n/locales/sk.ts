/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Slovak (AIM D-269). Partial for now: the most visible features are translated and every other
 * message falls back to English per key, which the viewer supports for any locale file (README "Adding a locale").
 * One file per feature catalogue under `sk/`, like the shipped locales.
 */
import type { Catalogue } from '../registry';
import { aimForkSk } from './sk/aim-fork'; // AIM-FORK: this line, fork-only strings (catalogues/aim-fork.en.ts)
import { aimForkWallsSk } from './sk/aim-fork-walls'; // AIM-FORK: this line, wall editor strings (catalogues/aim-fork-walls.en.ts)
import { aimForkCheckSk } from './sk/aim-fork-check'; // AIM-FORK: this line, check of the agent's model (catalogues/aim-fork-check.en.ts)
import { aimForkRealitySk } from './sk/aim-fork-reality'; // AIM-FORK: this line, the layer Reality (catalogues/aim-fork-reality.en.ts)
import { aimForkScansSk } from './sk/aim-fork-scans'; // AIM-FORK: this line, LiDAR scans over the model (catalogues/aim-fork-scans.en.ts)
import { aimForkPlan2dSk } from './sk/aim-fork-plan2d'; // AIM-FORK: this line, the 3D | 2D switch (catalogues/aim-fork-plan2d.en.ts)
import { aimForkDraftsSk } from './sk/aim-fork-drafts'; // AIM-FORK: this line, drafts of the AI (catalogues/aim-fork-drafts.en.ts)
import { panelNamesSk } from './sk/_panel-names';
import { activityTraySk } from './sk/activity-tray';
import { bcfSk } from './sk/bcf';
import { commandsSk } from './sk/commands';
import { documentMenuSk } from './sk/document-menu';
import { hierarchySk } from './sk/hierarchy';
import { keyboardShortcutsSk } from './sk/keyboard-shortcuts';
import { listsSk } from './sk/lists';
import { measureSk } from './sk/measure';
import { modelWorkspaceSk } from './sk/model-workspace';
import { panelNoModelSk } from './sk/panel-no-model';
import { propertiesSk } from './sk/properties';
import { propertiesPanelSk } from './sk/properties-panel';
import { propertiesSelectionSk } from './sk/properties-selection';
import { ribbonToolbarSk } from './sk/ribbon-toolbar';
import { sceneActionsSk } from './sk/scene-actions';
import { searchFiltersSk } from './sk/search-filters';
import { searchModalSk } from './sk/search-modal';
import { sectionPlanesSk } from './sk/section-planes';
import { sectionToolSk } from './sk/section-tool';
import { settingsSk } from './sk/settings';
import { sharedCommandsSk } from './sk/shared-commands';
import { shellChromeSk } from './sk/shell-chrome';
import { storeyContextSk } from './sk/storey-context';
import { viewerShellSk } from './sk/viewer-shell';
import { viewportLightingSk } from './sk/viewport-lighting';
import { visibilityReasonsSk } from './sk/visibility-reasons';
import { webgpuTroubleshootingSk } from './sk/webgpu-troubleshooting';

export default {
  ...panelNamesSk,
  ...activityTraySk,
  ...bcfSk,
  ...commandsSk,
  ...documentMenuSk,
  ...hierarchySk,
  ...keyboardShortcutsSk,
  ...listsSk,
  ...measureSk,
  ...modelWorkspaceSk,
  ...panelNoModelSk,
  ...propertiesSk,
  ...propertiesPanelSk,
  ...propertiesSelectionSk,
  ...ribbonToolbarSk,
  ...sceneActionsSk,
  ...searchFiltersSk,
  ...searchModalSk,
  ...sectionPlanesSk,
  ...sectionToolSk,
  ...settingsSk,
  ...sharedCommandsSk,
  ...shellChromeSk,
  ...storeyContextSk,
  ...viewerShellSk,
  ...viewportLightingSk,
  ...visibilityReasonsSk,
  ...webgpuTroubleshootingSk,
  ...aimForkSk, // AIM-FORK: this line
  ...aimForkWallsSk, // AIM-FORK: this line
  ...aimForkCheckSk, // AIM-FORK: this line
  ...aimForkRealitySk, // AIM-FORK: this line
  ...aimForkScansSk, // AIM-FORK: this line
  ...aimForkPlan2dSk, // AIM-FORK: this line
  ...aimForkDraftsSk, // AIM-FORK: this line
} satisfies Catalogue;
