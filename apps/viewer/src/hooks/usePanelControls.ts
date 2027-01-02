/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Coordinates the places a workspace panel can live — its home dock (the right
 * pane for `side` panels, the bottom strip for `bottom` panels), an in-app
 * floating window (#1201) and a torn-off OS / PiP window (#1208) — so the
 * activity bar, the floating host, the window host, the keyboard shortcuts and
 * the command palette all open / float / pop-out / close / re-dock identically.
 *
 * A panel is in exactly one of: `docked` (shown in its home region),
 * `floating`, `popped` (OS window) or `closed`.
 */

import { useCallback, useMemo } from 'react';
import { useViewerStore } from '@/store';
import { liftStartFold, useEmptyStartFold, useEmptyStartFoldsSidebarPane } from '@/components/viewer/welcome/useEmptyStartFold';
import type { UiSurface } from '@/lib/analytics-ui-events';
import {
  isAnalysisPanel,
  isLeftPanel,
  type WorkspacePanelId,
  type AnalysisPanelId,
} from '@/lib/panels/registry';
import { BOTTOM_PANEL_SETTER, isBottomPanel, isBottomPanelOpen } from '@/lib/panels/bottom-panels';
import { useBottomPanelFlags } from './useBottomPanelFlags';
// >>> AIM-FORK
import { sideDockedPanels } from '@/aim/aimSideDock';
import { propertiesClickCollapses } from '@/aim/aimRailToggle';
import { rightPaneHasPanel } from '@/aim/rightPane';
import { sendProperties, sendTree } from '@/aim/aimHostActions';
import { showsViewerProperties } from '@/aim/ownProperties';
// <<< AIM-FORK
import { openPanelWindow, closePanelWindow } from '@/services/panel-windows';

export type PanelLocation = 'docked' | 'floating' | 'popped' | 'closed';

export interface PanelControls {
  floatingIds: Set<WorkspacePanelId>;
  poppedIds: Set<WorkspacePanelId>;
  /** The side panel that owns the right pane right now. */
  activePanel: WorkspacePanelId;
  isOpen: (id: WorkspacePanelId) => boolean;
  panelLocation: (id: WorkspacePanelId) => PanelLocation;
  /** Open a panel in its home region (right pane or bottom strip). */
  openInHome: (id: WorkspacePanelId, source?: UiSurface) => void;
  /** Toggle a panel in its home region (second activation closes it). */
  toggle: (id: WorkspacePanelId, source?: UiSurface) => void;
  /** Pop the panel into an in-app floating window. */
  floatPanel: (id: WorkspacePanelId) => void;
  /** Tear the panel off into an OS / PiP window (another screen). */
  popOutPanel: (id: WorkspacePanelId) => void;
  /** Fully close a panel (stop floating, close its window, clear its dock flag). */
  closePanel: (id: WorkspacePanelId) => void;
  /** Re-dock a detached panel into its home region. */
  dockPanel: (id: WorkspacePanelId) => void;
}

function setDockedVisible(id: AnalysisPanelId, visible: boolean): void {
  const s = useViewerStore.getState();
  switch (id) {
    case 'compare': s.setComparePanelVisible(visible); break;
    case 'bcf': s.setBcfPanelVisible(visible); break;
    case 'validation': s.setIdsPanelVisible(visible); break;
    case 'lens': s.setLensPanelVisible(visible); break;
    case 'clash': s.setClashPanelVisible(visible); break;
    case 'extensions': s.setExtensionsPanelVisible(visible); break;
    case 'sources': s.setSourcesPanelVisible(visible); break;
    // Bottom-strip panels: one row of the table each (`BOTTOM_PANEL_SETTER`).
    case 'script': case 'gantt': case 'lists': case 'charts': case 'document': case 'flow': case 'drawing': case 'presentation': s[BOTTOM_PANEL_SETTER[id]](visible); break;
    case 'layers': s.setLayersPanelVisible(visible); break;
  }
}

export function usePanelControls(): PanelControls {
  const floatingPanels = useViewerStore((s) => s.floatingPanels);
  const poppedOutIds = useViewerStore((s) => s.poppedOutIds);
  const activePanel = useViewerStore((s) => s.sidebarActivePanel);
  // Bottom-strip visibility flags (their "docked" state), shallow-compared.
  const bottomFlags = useBottomPanelFlags();
  // The Hierarchy panel (left region, #1267) is "docked" while its slot is open.
  const leftPanelCollapsed = useViewerStore((s) => s.leftPanelCollapsed);
  const hierarchyFolded = useEmptyStartFold();
  const paneFolded = useEmptyStartFoldsSidebarPane();
  // The lower half of a docked split (#1266), also docked/visible.
  const secondaryPanel = useViewerStore((s) => s.sidebarSecondaryPanel);

  const floatingIds = useMemo(
    () => new Set<WorkspacePanelId>(floatingPanels.map((p) => p.id)),
    [floatingPanels],
  );
  const poppedIds = useMemo(() => new Set<WorkspacePanelId>(poppedOutIds), [poppedOutIds]);

  // >>> AIM-FORK: rail highlight shares the docked logic with the AIM panel state (#212)
  // A collapsed right pane shows nothing, so no side panel reads as docked then.
  const sidebarMode = useViewerStore((s) => s.sidebarMode);
  const { sideDocked, secondaryDocked } = useMemo(() => {
    const d = sideDockedPanels({
      sidebarMode,
      sidebarActivePanel: activePanel,
      sidebarSecondaryPanel: secondaryPanel,
      detached: new Set<string>([...floatingIds, ...poppedIds]),
    });
    return { sideDocked: d.primary as WorkspacePanelId | null, secondaryDocked: d.secondary as WorkspacePanelId | null };
  }, [sidebarMode, activePanel, secondaryPanel, floatingIds, poppedIds]);
  // <<< AIM-FORK

  const isDockedInHome = useCallback(
    (id: WorkspacePanelId): boolean => {
      if (id === 'hierarchy') return !leftPanelCollapsed && !hierarchyFolded; // left slot open
      if (isBottomPanel(id)) return isBottomPanelOpen(bottomFlags, id);
      // A side panel is docked as the right-pane primary OR the split secondary.
      return (id === sideDocked && !paneFolded) || id === secondaryDocked;
    },
    [sideDocked, secondaryDocked, bottomFlags, leftPanelCollapsed, hierarchyFolded, paneFolded],
  );

  const panelLocation = useCallback(
    (id: WorkspacePanelId): PanelLocation => {
      if (floatingIds.has(id)) return 'floating';
      if (poppedIds.has(id)) return 'popped';
      return isDockedInHome(id) ? 'docked' : 'closed';
    },
    [floatingIds, poppedIds, isDockedInHome],
  );

  const isOpen = useCallback(
    (id: WorkspacePanelId): boolean => floatingIds.has(id) || poppedIds.has(id) || isDockedInHome(id),
    [floatingIds, poppedIds, isDockedInHome],
  );

  const openInHome = useCallback((id: WorkspacePanelId, source: UiSurface = 'rail') => {
    // Hierarchy's home is the left slot, so reveal it instead of routing through
    // the right-pane / bottom-strip flags (#1267).
    if (isLeftPanel(id)) {
      if (sendTree('spatial')) return; // AIM-FORK: the host has the tree of the building (D-515)
      liftStartFold('left');
      useViewerStore.getState().setLeftPanelCollapsed(false);
      return;
    }
    // Bottom-strip panels never touch the right pane, so never lift its fold.
    if (!isBottomPanel(id)) liftStartFold('right');
    useViewerStore.getState().openPanelInHome(id, source);
  }, []);

  const toggle = useCallback((id: WorkspacePanelId, source: UiSurface = 'rail') => {
    // A pane folded for the start screen LOOKS closed: a toggle reveals it
    // rather than flipping stored state the user cannot see.
    if (isLeftPanel(id)) {
      if (sendTree()) return; // AIM-FORK: the host has the tree of the building (D-515)
      const s = useViewerStore.getState();
      if (liftStartFold('left')) { s.setLeftPanelCollapsed(false); return; }
      s.setLeftPanelCollapsed(!s.leftPanelCollapsed);
      return;
    }
    // >>> AIM-FORK: the host has its own Properties (D-515)
    if (id === 'properties' && !showsViewerProperties(useViewerStore.getState()) && sendProperties()) return;
    // <<< AIM-FORK
    if (!isBottomPanel(id) && liftStartFold('right')) { useViewerStore.getState().openPanelInHome(id, source); return; }
    // If the panel is the lower split half it's already docked below, so
    // toggling its rail icon closes that half (clears the split) rather than
    // promoting it to primary and collapsing the split out from under it (#1266).
    if (useViewerStore.getState().sidebarSecondaryPanel === id) {
      useViewerStore.getState().setSidebarSecondaryPanel(null);
      return;
    }
    // >>> AIM-FORK: properties icon toggles off by collapsing the column (#243)
    {
      const st = useViewerStore.getState();
      const detached = new Set<string>([...st.floatingPanels.map((p) => p.id), ...st.poppedOutIds]);
      if (propertiesClickCollapses(id, { ...st, detached })) {
        st.setSidebarMode('collapsed');
        return;
      }
    }
    // <<< AIM-FORK
    if (isBottomPanel(id)) useViewerStore.getState().toggleBottomPanel(id, source);
    else useViewerStore.getState().toggleWorkspacePanel(id, source);
  }, []);

  const floatPanel = useCallback((id: WorkspacePanelId) => {
    // The left nav panel stays docked on the left; it never floats (#1267).
    if (isLeftPanel(id)) {
      useViewerStore.getState().setLeftPanelCollapsed(false);
      return;
    }
    closePanelWindow(id);
    useViewerStore.getState().floatPanel(id);
    useViewerStore.getState().setRightPanelCollapsed(false);
  }, []);

  const popOutPanel = useCallback((id: WorkspacePanelId) => {
    if (isLeftPanel(id)) {
      useViewerStore.getState().setLeftPanelCollapsed(false);
      return;
    }
    void openPanelWindow(id);
  }, []);

  const closePanel = useCallback((id: WorkspacePanelId) => {
    if (isLeftPanel(id)) {
      useViewerStore.getState().setLeftPanelCollapsed(true);
      return;
    }
    // >>> AIM-FORK: closing floating Properties closes them, they do not come back in a column nobody had open
    if (id === 'properties' && !rightPaneHasPanel(useViewerStore.getState())) useViewerStore.getState().setSidebarMode('collapsed');
    // <<< AIM-FORK
    // If it was the lower split half, leave the split too (#1266).
    if (useViewerStore.getState().sidebarSecondaryPanel === id) {
      useViewerStore.getState().setSidebarSecondaryPanel(null);
    }
    useViewerStore.getState().closeFloatingPanel(id);
    closePanelWindow(id);
    if (isAnalysisPanel(id)) setDockedVisible(id, false);
  }, []);

  const dockPanel = useCallback((id: WorkspacePanelId) => openInHome(id), [openInHome]);

  return {
    floatingIds,
    poppedIds,
    activePanel,
    isOpen,
    panelLocation,
    openInHome,
    toggle,
    floatPanel,
    popOutPanel,
    closePanel,
    dockPanel,
  };
}
