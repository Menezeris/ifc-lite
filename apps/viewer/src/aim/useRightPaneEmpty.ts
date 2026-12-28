/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * True when an open right column would be an empty area: its panels float or are in windows of their own and no extension
 * draws in it. `SidebarDock` does not draw the column then, so the 3D takes its place; its width stays stored and a panel
 * docked back opens it again.
 */

import { useSyncExternalStore } from 'react';
import { useVisibleDockContributions } from '@/components/extensions/ExtensionDockHost';
import { getAnalysisExtensionById, getAnalysisExtensionsSnapshot, subscribeAnalysisExtensions } from '@/services/analysis-extensions';
import { useViewerStore } from '@/store';
import { rightPaneHasPanel } from './rightPane';

export function useRightPaneEmpty(): boolean {
  const hasPanel = useViewerStore(rightPaneHasPanel);
  const docked = useVisibleDockContributions('dock.right').length > 0;
  const analysis = useSyncExternalStore(subscribeAnalysisExtensions, getAnalysisExtensionsSnapshot, getAnalysisExtensionsSnapshot);
  const extension = getAnalysisExtensionById(analysis.activeId);
  const extensionOnRight = extension !== null && extension !== undefined && (extension.placement ?? 'right') === 'right';
  return !hasPanel && !docked && !extensionOnRight;
}
