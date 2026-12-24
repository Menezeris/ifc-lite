/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * A SELECT from the host on a phone shows the element, not its properties (AIM D-323). The bottom sheet covers more
 * than half of the 3D view and dims the rest, so after a QR scan the element the camera flew to was behind it. A tap
 * of the user still opens the sheet (D-077), and so does a SELECT that asks for a part of the panel.
 */

import type { EntityRef } from '@ifc-lite/sdk';
import { mobilePanelHost } from '@/lib/layout/form-factor';
import { useViewerStore } from '../store/index.js';

/** The element the host selected last, until another selection replaces it. */
let shownByHost: EntityRef | null = null;

/** Called once a SELECT has set the selection; true = the scene stays uncovered, an open sheet closes. */
export function keepSceneForHostSelect(wantsPanel: boolean): boolean {
  const state = useViewerStore.getState();
  shownByHost = null;
  if (wantsPanel || !state.isMobile || mobilePanelHost(state.formFactor) !== 'sheet') return false;
  shownByHost = state.selectedEntity;
  state.setLeftPanelCollapsed(true);
  state.setRightPanelCollapsed(true);
  return true;
}

/** Whether this selection is the host's; any other selection, or none, ends it. */
export function isShownByHost(selected: EntityRef | null): boolean {
  const same = selected !== null && shownByHost !== null
    && selected.modelId === shownByHost.modelId && selected.expressId === shownByHost.expressId;
  if (!same) shownByHost = null;
  return same;
}
