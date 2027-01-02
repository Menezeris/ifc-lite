/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The host shows Properties itself (AIM D-497). The viewer's own are the fallback of the right column: they came back
 * with every panel that closed, with a reset of the layout and with the start. While the host has the panel, the column
 * folds instead. Only what has no place elsewhere opens that slot on purpose: the check of a model, the list of the
 * reality and a command that names the panel. The left column is the same with Hierarchy: whatever opens it (the start, a
 * reset of the layout), it folds while the host has the tree; who asks for the tree gets the host's (`sendTree`).
 */

import { activeBottomPanel } from '../lib/panels/bottom-panels.js';
import { useViewerStore } from '../store/index.js';
import { hostShowsProperties, hostShowsTree, useAimHostActions } from './aimHostActions.js';
import { sideDockedPanels } from './aimSideDock.js';

type State = ReturnType<typeof useViewerStore.getState>;

/** The slot is open on purpose; ends when it leaves the column. */
let wanted = false;

/** Whether the right column shows Properties alone. */
export function showsViewerProperties(s: State): boolean {
  const detached = new Set<string>([...s.floatingPanels.map((p) => p.id), ...s.poppedOutIds]);
  const { primary, secondary } = sideDockedPanels({ ...s, detached });
  return primary === 'properties' && secondary === null;
}

/** Whether the phone layout shows Properties: one sheet for all, where a panel of the bottom strip comes first. */
function showsSheetProperties(s: State): boolean {
  return s.isMobile && !s.rightPanelCollapsed && activeBottomPanel(s) === null && s.sidebarActivePanel === 'properties';
}

/** The slot is in sight, in the column of the desktop or in the sheet of the phone. */
const showsSlot = (s: State): boolean => (s.isMobile ? showsSheetProperties(s) : showsViewerProperties(s));

/** Opens the slot of Properties in the viewer although the host has its own panel. */
export function openPropertiesSlot(): void {
  wanted = true;
  useViewerStore.getState().openPanelInHome('properties', 'programmatic');
}

/** Folds the column whenever it falls back to Properties the host shows; returns the end of it. */
export function foldPropertiesOfHost(): () => void {
  const fold = (s: State) => {
    if (hostShowsProperties() && !wanted && showsSlot(s)) {
      if (s.isMobile) s.setRightPanelCollapsed(true);
      else s.setSidebarMode('collapsed');
    }
    if (hostShowsTree() && !s.leftPanelCollapsed) s.setLeftPanelCollapsed(true);
  };
  const offStore = useViewerStore.subscribe((s, prev) => {
    if (wanted && showsSlot(prev) && !showsSlot(s) && prev.isMobile === s.isMobile) wanted = false;
    fold(s);
  });
  const offActions = useAimHostActions.subscribe(() => fold(useViewerStore.getState()));
  return () => {
    offStore();
    offActions();
    wanted = false;
  };
}
