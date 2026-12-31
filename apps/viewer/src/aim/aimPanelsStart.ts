/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * No side panel opens by itself in AIM (Samuel 28 Dec, AIM D-454). Upstream starts every page with the Hierarchy open and
 * remembers nothing about it, and the platform loads the viewer's page again for every window, dialog and return to it,
 * so the tree covered the scene each time. In AIM it starts closed and opens by its icon in the rail; who leaves it open
 * finds it open the next time. The right column does the same: upstream remembers it, so it is closed only the first time.
 * Samuel 31 Dec (AIM #242): the hierarchy lives in the Database of the register now, so the tree always starts closed and
 * an open tree is no longer remembered; the icon in the rail still opens it for the page.
 */

import { useViewerStore } from '@/store';

export const AIM_HIERARCHY_KEY = 'ifc-lite-aim-hierarchy';
const COLUMN_STARTED_KEY = 'ifc-lite-aim-column-started';

function readKept(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage refused: nothing was kept
  }
}

function keep(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage refused: the choice holds until the page is loaded again
  }
}

/** Called once at the start of the page; returns the stop of the remembering, for tests. */
export function startPanelsClosed(): () => void {
  useViewerStore.setState({ leftPanelCollapsed: true });
  try {
    localStorage.removeItem(AIM_HIERARCHY_KEY); // an open tree kept before #242 no longer opens it
  } catch {
    // storage refused: nothing was kept
  }
  if (readKept(COLUMN_STARTED_KEY) === null) {
    useViewerStore.getState().setSidebarMode('collapsed');
    keep(COLUMN_STARTED_KEY, 'yes');
  }

  return () => {};
}
