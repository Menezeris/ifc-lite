/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Whether the right column has a panel to show, or all of its panels are in windows of their own. */

import { sidebarPaneContent } from '@/lib/panels/rendered-panels';
import type { WorkspacePanelId } from '@/lib/panels/registry';

export interface RightPaneState {
  sidebarActivePanel: string;
  sidebarSecondaryPanel: string | null;
  floatingPanels: ReadonlyArray<{ id: string }>;
  poppedOutIds: ReadonlyArray<string>;
}

/** Collapsed or not: what an open column would show (`sidebarPaneContent`, the rule `SidebarPanelHost` draws by). */
export function rightPaneHasPanel(s: RightPaneState): boolean {
  const detached = (id: WorkspacePanelId) => s.floatingPanels.some((p) => p.id === id) || s.poppedOutIds.includes(id);
  return sidebarPaneContent(s.sidebarActivePanel as WorkspacePanelId, s.sidebarSecondaryPanel as WorkspacePanelId | null, detached).shown !== null;
}
