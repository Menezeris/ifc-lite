/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Vykonanie bridge správ pohľadu (AIM D-083 fáza 1) cez existujúce cesty
 * viewera: rez cez `showSectionCut`/`clearSectionCut` (tá istá cesta ako SDK
 * `setSection` a BCF viewpoint, Section tool ho ukáže a dá sa posúvať),
 * kamera cez `cameraCallbacks` + `bim.viewer.flyTo` (lenivo `viewCamera.ts`, D-098). `SET_VIEW_MODE`
 * nie je režim (D-161): `2d` = kamera zhora a vodorovný rez na bežnom 3D canvase (alebo uložený pohľad
 * podlažia z Presentation), `3d` = perspektívna kamera, `split` = dlaždice (3D + výkres PDF podlažia). Vracia ref, aby ho listener v AimBridge
 * mohol volať bez re-registrácie. `QUERY` (AIM D-085) odpovedá rodičovi na `origin`.
 */

import { useEffect, useRef } from 'react';
import { useViewerStore } from '@/store';
import { clearSectionCut, showSectionCut } from '@/store/section-active';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import type { BimContext } from '@ifc-lite/sdk';
import { guidForEntity, resolveGuids, resolveSelector } from './bridge-protocol.js';
import type { ViewInboundMessage } from './view-protocol.js';
import { preloadTabs, setTopView, withTabs } from './viewTabsStore.js';
import { VIEWER_AXIS, cameraStep, pickStorey } from './viewCommands.js';
import { TOP_VIEW_CUT_M, applyDrawingOverlay, cutAtStorey, sectionRenderBounds } from './storeyCut.js';
import { usePlan2d, type PlanLook } from './plan2dStore.js';
import { noteIssue, track } from './command-gate.js';
import { CAMERA_SETTLE_MAX_MS, waitCameraSettled } from './cameraSettle.js';
import { AUTO_ROTATE_SPEED } from './autoRotatePlan.js';
import { applyUnderlaySet } from './underlaysApply.js';
import { useAimPlanPosition } from './aimPlanPosition.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { onStoreChangeForCut, stopStoreyCutFollow } from './storeyCutFollow.js';

type FocusSummary = () => { count: number; guids: string[] };
/** Zvýraznenie z FOCUS (#94) - poskytne ho AimBridge po lenivom načítaní príkazov viditeľnosti. */
let focusProvider: FocusSummary | undefined;
export function setFocusProvider(f: FocusSummary | undefined): void {
  focusProvider = f;
}

/** Zmeny pohľadu od posledného potvrdeného príkazu (D-125) - poskytne ich AimBridge pre `view_state`. */
let changesProvider: (() => string[]) | undefined;
export function setChangesProvider(f: (() => string[]) | undefined): void {
  changesProvider = f;
}

/** D-085 (obálky, stav, rez cez prvok) sa načíta až pri prvom použití - mimo vstupného balíka. */
let queries: Promise<typeof import('./viewQueries.js')> | null = null;
const loadQueries = () => (queries ??= import('./viewQueries.js'));
const GUIDS = { resolveGuids, guidForEntity, sectionRenderBounds };
/** Prepínač 3D | 2D (AIM D-477) - lenivo. */
let planLoad: Promise<typeof import('./plan2d.js')> | null = null;
const loadPlan = () => (planLoad ??= import('./plan2d.js'));
let camera: Promise<typeof import('./viewCamera.js')> | null = null;
const loadCamera = () => (camera ??= import('./viewCamera.js'));
let panels: Promise<typeof import('./aimPanels.js')> | null = null;
const loadPanels = () => (panels ??= import('./aimPanels.js'));
let panelScroll: Promise<typeof import('./aimPanelScroll.js')> | null = null;
const loadPanelScroll = () => (panelScroll ??= import('./aimPanelScroll.js'));
/** Otáčanie kamery dokola (AIM #247) - lenivo, bežiaca slučka sa pri odpojení mosta zastaví. */
let autoRotate: Promise<typeof import('./autoRotate.js')> | null = null;
const loadAutoRotate = () => (autoRotate ??= import('./autoRotate.js'));
/** Otáčanie práve beží: `APPLIED` nečaká na ustálenie kamery, ktorá sa nikdy neustáli. */
let autoRotating = false;
/** Rezný box (AIM D-132): modul stiahnutý pri pripojení, aby box bežal v poradí s ostatnými príkazmi. */
let boxModules: [typeof import('./viewQueries.js'), typeof import('./sectionBox.js')] | null = null;
const loadBox = () => Promise.all([loadQueries(), import('./sectionBox.js')]).then((m) => (boxModules = m));
let measure: Promise<typeof import('./measureShow.js')> | null = null;
/** Kóty od hosta (AIM D-124) - lenivo, mimo vstupného balíka. */
const loadMeasure = () => (measure ??= import('./measureShow.js'));
let route: Promise<typeof import('./routeShow.js')> | null = null;
const loadRoute = () => (route ??= import('./routeShow.js'));
const TARGETS = { resolveGuids, resolveSelector };

/**
 * Posledná voľba widgetu od hosta. Každý nový rez zakladá rovinu so
 * zobrazeným widgetom, preto sa voľba použije aj na rez bez `showGizmo`
 * (#63, D-101); zrušenie rezu aj odpojenie mosta ju zabudne.
 */
let lastGizmo: boolean | undefined;

/** Widget (quad, obrys, nápoveda a rukoväť, aj steny boxu) aktívneho rezu; bez hodnoty platí posledná voľba. */
export function applyGizmo(show: boolean | undefined): void {
  if (show !== undefined) lastGizmo = show;
  const want = show ?? lastGizmo;
  if (want === undefined) return;
  const state = useViewerStore.getState();
  if (state.sectionPlane.showGizmo !== want) state.setSectionPlaneShowGizmo(state.sectionPlane.id, want);
}

/** Uložené pohľady z Presentation (AIM D-161): lenivý most, ktorý sa pripojí pri prvej správe hosta. */
let views: Promise<typeof import('./viewsBridge.js')> | null = null;
export function runViewsMessage(raw: unknown, post: (msg: unknown) => void): void {
  track((views ??= import('./viewsBridge.js')).then((m) => m.runViewsMessage(raw, { post, noteIssue, track, guids: GUIDS })));
}

/** Rezný box (AIM D-132) - tie isté obálky ako rez cez prvok, lenivo. */
export function runSectionBox(raw: unknown): void {
  const run = ([q, b]: NonNullable<typeof boxModules>) => {
    if (!b.isSectionBoxMessage(raw)) return noteIssue('SET_SECTION_BOX: neplatná správa');
    // Box je rez ako ostatné: skrytý widget od hosta (#322) platí aj pre neho.
    track(q.applySectionBox(raw, GUIDS).then((ok) => { if (ok) applyGizmo(undefined); else noteIssue('SET_SECTION_BOX: prvky bez geometrie'); }));
  };
  if (boxModules) run(boxModules);
  else track(loadBox().then(run));
}

/** `mode=3d`: z 2D späť na pohľad spred neho (AIM D-477), inak perspektívna kamera; z pohľadu zhora (ortho) aj izometria. */
function perspective3d(): Promise<void> | void {
  if (usePlan2d.getState().storey) return loadPlan().then((m) => m.leavePlan());
  const s = useViewerStore.getState();
  if (s.projectionMode === 'perspective') return;
  s.setProjectionMode('perspective');
  s.cameraCallbacks.home?.();
}

/** Stav pre `APPLIED` (D-101): rez, režim, výber a viditeľnosť po vykonaní príkazov. */
export async function appliedViewState(budgetMs = CAMERA_SETTLE_MAX_MS): Promise<Record<string, unknown>> {
  const q = await loadQueries();
  // Kamera po obnove pohľadu ešte dobieha animáciu; stav má niesť jej cieľ (AIM #97, D-122).
  const settled = await waitCameraSettled(() => (autoRotating ? null : useViewerStore.getState().cameraCallbacks.getViewpoint?.() ?? null), { maxMs: Math.min(CAMERA_SETTLE_MAX_MS, budgetMs) });
  const s = q.queryViewState(useViewerStore.getState(), { ...GUIDS, focus: focusProvider });
  return {
    ...(autoRotating ? { auto_rotate: true } : {}),
    section: s.section, camera: s.camera, view: s.view, plan_2d: s.plan_2d,
    // Limit vypršal počas pohybu (používateľ otáča kamerou): póza nie je cieľ, nech to host vie.
    ...(settled ? {} : { camera_moving: true }),
    ...q.appliedSelection(s.selection), hidden_count: s.hidden_count, isolated_count: s.isolated_count, focus: s.focus,
    panels: s.panels, photo_pins: s.photo_pins, underlays_3d: s.underlays_3d, ...(s.underlays_3d && s.underlays.length > 0 ? { underlays: s.underlays } : {}), ...(s.plan_position ? { plan_position: s.plan_position } : {}), ...(s.panel_view ? { panel_view: s.panel_view } : {}), tabs: s.tabs, layout: s.layout, ...(s.property_focus ? { property_focus: s.property_focus } : {}), ...(s.document ? { document: s.document } : {}),
    ...(s.ids_local ? { ids_local: q.briefIdsLocal(s.ids_local) } : {}),
  };
}


export function useAimViewCommands(bim: BimContext) {
  const { storeyOptions: storeys } = useFloorplanView();
  const sectionToken = useRef(0);
  // Voľba widgetu patrí relácii mosta: nová relácia (iný `bim`) začína s predvoleným widgetom.
  useEffect(() => {
    // Dotazy stavu sa stiahnu hneď po pripojení: prvé `APPLIED` (D-101) na ne inak čakalo (D-102).
    void loadQueries();
    // Záložky a rezný box (D-132) tiež: ich príkazy idú synchrónne v poradí s ďalšími.
    void preloadTabs();
    void loadBox();
    const stopCutFollow = useViewerStore.subscribe(onStoreChangeForCut);
    return () => {
      stopCutFollow();
      stopStoreyCutFollow();
      lastGizmo = undefined;
      autoRotating = false;
      void autoRotate?.then((m) => m.stopAutoRotate());
      void views?.then((m) => m.stopViewsBridge());
    };
  }, [bim]);
  /**
   * 2D podlažia (`mode=2d`) = ten istý prepínač 3D | 2D ako v lište nad modelom (AIM D-477): kamera zhora a rez
   * `cutM` nad podlahou (bez neho posledná výška, štandard 1 m) na živom 3D, bez zámku. Uložený pohľad podlažia sa otvára menom (`view`), nie namiesto 2D.
   */
  const openTop = async (guid: string | undefined, note: (issue: string) => void, look?: PlanLook, cutM?: number): Promise<void> => {
    const plan = await loadPlan();
    const target = guid ? storeys.find((s) => s.guid === guid) : plan.planStorey(storeys);
    if (!target) return note(guid ? 'SET_VIEW_MODE: podlažie sa vo vieweri nenašlo' : 'SET_VIEW_MODE: model nemá podlažia');
    if (!plan.enterPlan(target, { look, cutM })) note('SET_VIEW_MODE: rozsah modelu pre rez nie je známy');
  };
  const run = (msg: ViewInboundMessage, origin = '*') => {
    switch (msg.type) {
      case 'SET_SECTION': {
        if (msg.action === 'gizmo') {
          // Len widget aktívneho rezu, rez ostáva (#63); čakajúci rez cez prvok neruší.
          applyGizmo(msg.showGizmo);
          return;
        }
        // Novší rez zruší čakajúce opakovanie staršieho rezu cez prvok.
        const token = ++sectionToken.current;
        if (msg.action === 'clear') {
          lastGizmo = undefined;
          clearSectionCut(useViewerStore.getState);
          return;
        }
        if (msg.storeyGuid) {
          const storey = pickStorey(storeys, msg.storeyGuid);
          if (!storey) {
            noteIssue('SET_SECTION: podlažie sa vo vieweri nenašlo');
            return;
          }
          const { activeTool } = useViewerStore.getState();
          if (!cutAtStorey(storey, msg.offsetM ?? TOP_VIEW_CUT_M, msg.flipped === true, () => applyGizmo(msg.showGizmo))) noteIssue('SET_SECTION: rozsah modelu pre rez nie je známy');
          else applyDrawingOverlay(msg.drawingOverlay);
          // The host cuts the storey itself (rooms of a storey, AIM D-303): the bar of the Section tool stays closed.
          if (msg.keepTool) useViewerStore.getState().setActiveTool(activeTool, 'programmatic');
          return;
        }
        // The 2D overlay changes only together with a section that was set (a failed cut leaves it).
        if (msg.guids?.length || msg.coordinate !== undefined) {
          // Rez cez prvok alebo na presnej súradnici IFC sveta (D-085).
          track(loadQueries()
            .then((q) => q.cutThroughTarget(msg, () => sectionToken.current === token, GUIDS, () => applyGizmo(msg.showGizmo)))
            .then((ok) => {
              if (ok) applyDrawingOverlay(msg.drawingOverlay);
              else noteIssue('SET_SECTION: prvok bez geometrie alebo bez osi');
            }));
          return;
        }
        if (msg.axis && msg.position !== undefined) {
          showSectionCut(useViewerStore.getState, {
            axis: VIEWER_AXIS[msg.axis],
            position: msg.position,
            flipped: msg.flipped === true,
          });
          applyDrawingOverlay(msg.drawingOverlay);
          applyGizmo(msg.showGizmo);
        }
        return;
      }
      case 'SET_CAMERA': {
        // Smer, Set view rezu, póza od hosta, rámovanie (AIM D-098) - lenivo.
        const step = cameraStep(msg.preset);
        track(loadCamera().then((c) => c.runCamera(msg, step, bim, TARGETS)));
        return;
      }
      case 'MEASURE_SHOW': {
        track(loadMeasure().then((m) => m.showMeasurements(msg)));
        return;
      }
      case 'ROUTE_SHOW': {
        // Čiara trasy od hosta (AIM D-137) - lenivo, kreslí ju AimRouteLayer.
        track(loadRoute().then((m) => m.showRoute(msg)));
        return;
      }
      case 'SET_PANELS': {
        track(loadPanels().then((m) => m.applyPanels(msg.panels ?? {}, noteIssue, msg.panel_layout)));
        return;
      }
      case 'AUTO_ROTATE': {
        track(loadAutoRotate().then((m) => {
          if (msg.action === 'stop') { m.stopAutoRotate(); autoRotating = false; return; }
          autoRotating = m.startAutoRotate(msg.speedDegS ?? AUTO_ROTATE_SPEED.default, msg.direction ?? 'left', {
            noteIssue,
            onEnded: () => { autoRotating = false; },
          });
        }));
        return;
      }
      case 'SET_UNDERLAYS_3D': {
        applyUnderlaySet(msg, noteIssue);
        return;
      }
      case 'SET_PLAN_POSITION': {
        useAimPlanPosition.getState().setEnabled(msg.show);
        return;
      }
      case 'SET_PHOTO_PINS': {
        useCapturePinsStore.getState().setVisible(msg.show);
        return;
      }
      case 'SCROLL_PANEL': {
        track(loadPanelScroll().then((m) => m.scrollPanel(msg, noteIssue)));
        return;
      }
      case 'ZOOM_PANEL': {
        track(loadPanelScroll().then((m) => m.zoomPanel(msg.zoom, msg.panel, noteIssue)));
        return;
      }
      case 'SET_VIEW_MODE': {
        const storey = pickStorey(storeys, msg.storeyGuid);
        if (storey === null) {
          noteIssue('SET_VIEW_MODE: podlažie sa vo vieweri nenašlo');
          return;
        }
        // AIM D-477: 2D = prepínač 3D | 2D na tom istom 3D canvase, 3D = späť na pohľad spred neho, split = dlaždice 3D + výkres PDF podlažia (D-157). Dokument na celú plochu sa vráti na 3D záložku.
        const p = withTabs((m) => {
          m.activate('3d');
          if (msg.mode === '3d') { m.beside(null, noteIssue); return; }
          const top = openTop(storey?.guid, noteIssue, msg.look, msg.cutM);
          if (msg.mode !== 'split') return top;
          return top.then(() => {
            const shown = usePlan2d.getState().storey;
            if (shown) return m.splitWithDrawing(shown.guid, noteIssue, msg.documentId);
          });
        });
        const done = msg.mode === '3d' ? (p ? p.then(perspective3d) : perspective3d()) : p;
        if (done) track(done);
        return;
      }
      case 'QUERY': {
        void loadQueries().then((q) => q.answerQuery(msg, origin, { ...GUIDS, focus: focusProvider, changes: changesProvider }));
        return;
      }
    }
  };
  const ref = useRef(run);
  // Najnovšie podlažia bez re-registrácie listenera v AimBridge; staršie `VIEW_TABS open` pre pôdorys idú cez ne.
  useEffect(() => {
    ref.current = run;
    setTopView(openTop);
    return () => setTopView(null);
  });
  return ref;
}
