/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Stredná plocha viewera (AIM-FORK, `ViewerLayout.tsx`): 3D canvas a panel
 * dokumentu D-075, od D-132 riadené záložkami. Presunuté sem z AIM-FORK bloku
 * `ViewerLayout.tsx` (súbor je na rozpočte veľkosti), správanie panelov je to
 * isté: oba sú stále pripojené (WebGPU canvas sa nikdy neremountuje) a len sa
 * zbaľujú. 2D plán vedľa 3D (D-072 split) a 2D režim na celú plochu (D-075)
 * sú od D-161 vypnuté.
 *
 * D-132 (karty dokumentov sa do záložiek zosúlaďujú v lenivej lište `AimViewTabsBar`):
 * dokument sa ukáže len ako aktívna záložka (3D sa zbalí, dokument má
 * celú plochu) alebo vedľa 3D záložky ("Vedľa"); keď je aktívna 3D záložka,
 * otvorené dokumenty čakajú v lište.
 */

import { useAimHostActions } from './aimHostActions.js';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { PanelImperativeHandle } from 'react-resizable-panels';
import { useViewerStore } from '@/store';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import { useAimCalibrationExit } from './useAimCalibrationExit.js';
import { centerLayout, docCoversScene, isTiled } from './viewTabsLayout.js';
import { useAimViewTabs } from './viewTabsStore.js';
import { useAimPlanRefit } from './useAimPlanRefit.js';

/** Šírka panela dokumentu pri prvom otvorení vedľa 3D, % strednej skupiny. */
const DOC_PANE_OPEN_PCT = '42%';

/** react-resizable-panels v4 berie percentá len ako reťazec; holé číslo sú pixely. */
function resizePanelPct(panel: PanelImperativeHandle, size: string): void {
  (panel.resize as unknown as (size: string) => void)(size);
}

export function useAimCenterPanes(isMobile: boolean) {
  // AIM #211: kalibračný pohľad zhora sa po zmene veľkosti plochy (stĺpec vlastností) znova vyplní.
  useAimPlanRefit(isMobile);
  useEffect(() => {
    let stop: (() => void) | null = null;
    let left = false;
    void import('./cameraKeep.js').then((m) => { if (!left) stop = m.keepCameraAcrossLayouts(); });
    return () => {
      left = true;
      stop?.();
    };
  }, []);
  // D-161: zámok kamery trvá len počas kalibrácie podkladu (D-072).
  const { exitDrawingView } = useFloorplanView();
  useAimCalibrationExit(exitDrawingView);
  // 3D sa zbalí pri dokumente ako aktívnej záložke (D-132).
  const tabs = useAimViewTabs((s) => s.tabs);
  const activeId = useAimViewTabs((s) => s.activeId);
  const besideId = useAimViewTabs((s) => s.besideId);
  // D-157: pri dlaždiciach je 3D panel na celú plochu, canvas sa posunie do živej dlaždice.
  const tiled = isTiled(useAimViewTabs((s) => s.layout), isMobile);
  const frame = useAimViewTabs((s) => s.frame);
  const tileFrame = tiled && frame ? frame : undefined;
  const layout = useMemo(() => centerLayout({ tabs, activeId, besideId }, tiled), [tabs, activeId, besideId, tiled]);
  const collapse3d = !isMobile && layout.collapse3d;
  const collapse3dRef = useRef(collapse3d);
  collapse3dRef.current = collapse3d;
  const viewport3dPanelRef = useRef<PanelImperativeHandle>(null);
  useEffect(() => {
    const panel = viewport3dPanelRef.current;
    if (!panel) return;
    if (collapse3d && !panel.isCollapsed()) panel.collapse();
    else if (!collapse3d && panel.isCollapsed()) {
      panel.expand();
      // 3D sa vráti na šírku spred zbalenia (celú): výkres vedľa neho by ostal prúžok (AIM D-412).
      const doc = docPanelRef.current;
      if (docPaneVisibleRef.current && doc && doc.getSize().asPercentage < 20) resizePanelPct(doc, DOC_PANE_OPEN_PCT);
    }
  }, [collapse3d]);
  // Ťahanie úchytky smie 3D zbaliť len vtedy, keď to chce rozloženie.
  const onViewport3dResize = useCallback(() => {
    const panel = viewport3dPanelRef.current;
    if (panel?.isCollapsed() && !collapse3dRef.current) panel.expand();
  }, []);

  // Panel dokumentu: otvorené karty mimo 2D na celú plochu a (D-132) aktívna alebo vedľa.
  // D-182: záložka knižnice požiadaviek používa ten istý panel.
  // Na mobile záložky nie sú (prekrytie D-075 je len pre dokumenty).
  const docCount = useViewerStore((s) => s.docTabs.length);
  const docPaneOpen = docCount > 0 || (!isMobile && tabs.some((t) => t.kind === 'req' || t.kind === 'photo'));
  // AIM D-259: na mobile dokument prekrýva 3D, kým si 3D nevyžiada host (`VIEW_TABS activate`) alebo používateľ.
  const mobileScene = useAimViewTabs((s) => s.mobileScene);
  const mobileDocOnTop = isMobile && docCoversScene(docCount, mobileScene);
  // Iná aktívna karta (otvorenie alebo prepnutie dokumentu) ho vráti navrch; bez kariet príznak zaniká.
  const activeDocTabId = useViewerStore((s) => s.activeDocTabId);
  const seenDocRef = useRef(activeDocTabId);
  useEffect(() => {
    const changed = activeDocTabId !== seenDocRef.current;
    seenDocRef.current = activeDocTabId;
    if ((changed || docCount === 0) && useAimViewTabs.getState().mobileScene) useAimViewTabs.setState({ mobileScene: false });
  }, [activeDocTabId, docCount]);
  const docPaneVisible = docPaneOpen && (isMobile ? mobileDocOnTop : layout.docPane);
  const docPaneVisibleRef = useRef(docPaneVisible);
  docPaneVisibleRef.current = docPaneVisible;
  const docPanelRef = useRef<PanelImperativeHandle>(null);
  useEffect(() => {
    const panel = docPanelRef.current;
    if (!panel) return;
    if (docPaneVisible && panel.isCollapsed()) {
      panel.expand();
      // Panel začína na 0 a je posledný v skupine: prvé otvorenie by bolo len prúžok.
      if (panel.getSize().asPercentage < 20) resizePanelPct(panel, DOC_PANE_OPEN_PCT);
    } else if (!docPaneVisible && !panel.isCollapsed()) {
      panel.collapse();
    }
  }, [docPaneVisible]);
  // Ťahanie nesmie zbaliť viditeľný panel (opätovné otvorenie karty ho nerozbalí).
  const onDocPaneResize = useCallback(() => {
    const panel = docPanelRef.current;
    if (panel?.isCollapsed() && docPaneVisibleRef.current) {
      panel.expand();
      if (panel.getSize().asPercentage < 20) resizePanelPct(panel, DOC_PANE_OPEN_PCT);
    }
  }, []);

  // The host shows the tree of the building (D-515): the layout draws no left column.
  const hostTree = useAimHostActions((state) => state.hostTree);
  return {
    viewport3dPanelRef, onViewport3dResize,
    docPaneOpen, docPaneVisible, docPanelRef, onDocPaneResize, tileFrame,
    mobileDocOnTop, mobileDocBehind: isMobile && docCount > 0 && mobileScene, hostTree,
  };
}
