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
import { panelNamesSk } from './sk/_panel-names';
import { documentMenuSk } from './sk/document-menu';
import { hierarchySk } from './sk/hierarchy';
import { keyboardShortcutsSk } from './sk/keyboard-shortcuts';
import { modelWorkspaceSk } from './sk/model-workspace';
import { panelNoModelSk } from './sk/panel-no-model';
import { propertiesPanelSk } from './sk/properties-panel';
import { propertiesSelectionSk } from './sk/properties-selection';
import { ribbonToolbarSk } from './sk/ribbon-toolbar';
import { sceneActionsSk } from './sk/scene-actions';
import { sectionPlanesSk } from './sk/section-planes';
import { sectionToolSk } from './sk/section-tool';
import { settingsSk } from './sk/settings';
import { shellChromeSk } from './sk/shell-chrome';
import { storeyContextSk } from './sk/storey-context';
import { viewerShellSk } from './sk/viewer-shell';
import { visibilityReasonsSk } from './sk/visibility-reasons';

export default {
  ...panelNamesSk,
  ...documentMenuSk,
  ...hierarchySk,
  ...keyboardShortcutsSk,
  ...modelWorkspaceSk,
  ...panelNoModelSk,
  ...propertiesPanelSk,
  ...propertiesSelectionSk,
  ...ribbonToolbarSk,
  ...sceneActionsSk,
  ...sectionPlanesSk,
  ...sectionToolSk,
  ...settingsSk,
  ...shellChromeSk,
  ...storeyContextSk,
  ...viewerShellSk,
  ...visibilityReasonsSk,
  ...aimForkSk, // AIM-FORK: this line
} satisfies Catalogue;
