/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The 3D | 2D switch at work (AIM D-477). 2D = the live canvas from above, orthographic, cut over the storey
 * floor (1 m, `cutM` of the store). Going in remembers the camera, the cuts, the projection and the tool; the click on 3D gives them back.
 * Nothing is locked: turning the model (ViewCube, a command, a saved view) simply ends 2D, and a cut somebody else
 * put on screen in the meantime is theirs and stays.
 */

import { useViewerStore } from '@/store';
import { activeSectionPlane, clearSectionCut } from '@/store/section-active';
import { toGlobalIdFromModels } from '@/store/globalId';
import type { CameraViewpoint, SectionPlane } from '@/store/types';
import type { StoreyOption } from '@/hooks/useFloorplanView';
import { percentToWorld, sectionAxisRange } from '@/lib/section/section-distance';
import { looksDown } from './aimRoomFill.js';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { calibratedPlan, defaultStorey, sameStorey, sheetUp, storeyAt } from './plan2dPick.js';
import type { PlanLevels } from './plan2dSheet.js';
import { usePlan2d, type PlanLook } from './plan2dStore.js';
import { toPlanCut } from './planProtocol.js';
import { applyFacePreset } from './presetFresh.js';
import { applyDrawingOverlay, cutAtStorey, sectionRenderBounds, storeyFrameY } from './storeyCut.js';
import { stopStoreyCutFollow } from './storeyCutFollow.js';

type State = ReturnType<typeof useViewerStore.getState>;

/** What 3D looked like before the click on 2D. */
interface Before {
  viewpoint: CameraViewpoint | null;
  plane: SectionPlane;
  others: SectionPlane[];
  cutVisible: boolean;
  projection: State['projectionMode'];
  tool: string;
  overlay: boolean;
}

/** 2D of one 3D tile, put aside while another tile has the canvas. */
export interface PlanSession { storey: StoreyOption; before: Before; pdfId: string | null }

/** Camera within this of straight down still reads as a plan; the ViewCube's turn about the vertical stays in 2D. */
const DOWN_COS = 0.9995;
const CAMERA_MS = 300;

let before: Before | null = null;
/** Our own cut; a plane with another id was put there by somebody else. */
let planeId: string | null = null;
/** The camera has arrived above the plan, so a turn from now on is the person's. */
let armed = false;
let watching: number | null = null;
/** The drawing 2D itself laid under the cut (never one that was on before). */
let pdfId: string | null = null;
/** The person wants the drawing under the cut: a storey without one does not end the wish (check 31 Dec, 26). */
let pdfWanted = false;
let known: readonly StoreyOption[] = [];

/** The storeys the pickers list now: a moved cut can belong to another one. */
export function setPlanStoreys(storeys: readonly StoreyOption[]): void {
  known = storeys;
}

const get = () => useViewerStore.getState();

/** Height of a storey over the building's own zero, as its model writes it. */
const level = (s: Pick<State, 'models'>, of: { modelId: string; expressId: number }) =>
  s.models.get(of.modelId)?.ifcDataStore?.spatialHierarchy?.storeyElevations.get(of.expressId);
const byLevel = (storeys: readonly StoreyOption[], s: Pick<State, 'models'>) =>
  storeys.map((o) => ({ option: o, guid: o.guid, name: o.name, elevation: level(s, o.info) ?? o.elevation }));

/** The storey picked in the tree: isolated there, or its row selected. */
export function pickedStorey(storeys: readonly StoreyOption[], s: Pick<State, 'selectedStoreys' | 'selectedEntityId' | 'models' | 'resolveGlobalIdFromModels'> = get()): StoreyOption | null {
  const id = s.selectedStoreys.size === 1 ? [...s.selectedStoreys][0] : s.selectedEntityId;
  const ref = id === null ? null : s.resolveGlobalIdFromModels(id);
  const model = ref && s.models.get(ref.modelId);
  const own = ref && model?.ifcDataStore?.spatialHierarchy?.byStorey.has(ref.expressId) ? ref : null;
  if (!own) return null;
  return listedStorey(storeys, s, own);
}

/** The storey the selected element stands on (AIM check 31 Dec, 23): a row of the page picked on another storey. */
export function elementStorey(storeys: readonly StoreyOption[], s: Pick<State, 'selectedEntityId' | 'models' | 'resolveGlobalIdFromModels'> = get()): StoreyOption | null {
  const ref = s.selectedEntityId === null ? null : s.resolveGlobalIdFromModels(s.selectedEntityId);
  const storeyId = ref ? s.models.get(ref.modelId)?.ifcDataStore?.spatialHierarchy?.elementToStorey.get(ref.expressId) : undefined;
  return ref && storeyId !== undefined ? listedStorey(storeys, s, { modelId: ref.modelId, expressId: storeyId }) : null;
}

function listedStorey(storeys: readonly StoreyOption[], s: Pick<State, 'models'>, own: { modelId: string; expressId: number }): StoreyOption | null {
  // A federation lists a storey once: the other models' one is found by its height.
  const height = level(s, own);
  const listed = byLevel(storeys, s);
  const exact = listed.find(({ option: o }) => o.info.modelId === own.modelId && o.info.expressId === own.expressId);
  return exact?.option ?? sameStorey(listed, null, height ?? null)?.option ?? null;
}

/** The storey a click on 2D opens: picked in the tree, else shown last, else the ground floor. */
export const planStorey = (storeys: readonly StoreyOption[]): StoreyOption | null =>
  pickedStorey(storeys) ?? defaultStorey(byLevel(storeys, get()), usePlan2d.getState().lastGuid)?.option ?? null;

function remember(s: State): Before {
  return {
    viewpoint: s.cameraCallbacks.getViewpoint?.() ?? null,
    plane: { ...s.sectionPlane }, others: s.inactiveSectionPlanes.map((p) => ({ ...p })),
    cutVisible: s.sceneState.section.visible, projection: s.projectionMode, tool: s.activeTool,
    overlay: s.drawing2DDisplayOptions.show3DOverlay,
  };
}

/** After every placing of our cut: no quad over the plan and no Section bar, a click selects. */
function settleCut(tool: string): void {
  const s = get();
  planeId = s.sectionPlane.id;
  if (s.sectionPlane.showGizmo) s.setSectionPlaneShowGizmo(s.sectionPlane.id, false);
  if (s.activeTool !== tool) s.setActiveTool(tool, 'programmatic');
}

/** Show `storey` in 2D; from 3D it also turns the camera, inside 2D the camera stays. False = the model has no range yet. */
export function enterPlan(storey: StoreyOption, options: { look?: PlanLook; cutM?: number; fromTree?: boolean } = {}): boolean {
  const s = get();
  const cutM = options.cutM ?? usePlan2d.getState().cutM;
  const memo = before ?? remember(s);
  // Tools that need a free camera or draw the cut themselves make no sense from above; measuring goes on.
  const tool = s.activeTool === 'section' || s.activeTool === 'walk' ? 'select' : s.activeTool;
  if (!cutAtStorey(storey, cutM, false, () => settleCut(tool))) return false;
  const fresh = before === null;
  before = memo;
  applyDrawingOverlay(false);
  // The tree's own pick isolates what the person asked for, also a storey of another model.
  if (!options.fromTree) releaseOtherStorey(storey);
  usePlan2d.setState({ storey, cutM, lastGuid: storey.guid, ...(options.look ? { look: options.look } : {}) });
  movePdf(storey);
  if (fresh || !cameraDown()) {
    armed = false;
    s.setProjectionMode('orthographic');
    lookDown(storey);
  }
  watch();
  return true;
}

/** From above, turned the way the storey's own drawing is printed, with the storey (not the whole site) filling the view. */
function lookDown(storey: StoreyOption): void {
  const s = get();
  const cam = s.cameraCallbacks;
  const view = cam.getViewpoint?.();
  const box = sectionRenderBounds(s);
  if (!view || !box || !cam.applyViewpoint) return void applyFacePreset(cam, 'top');
  const up = sheetUp(planDrawing(storey)?.placement?.affine);
  const target = { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 };
  const away = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z, 1) * 2;
  cam.applyViewpoint({ ...view, target, position: { ...target, y: target.y + away }, up: { x: up.x, y: 0, z: up.z }, projectionMode: 'orthographic' }, false);
  fitPlan(storey);
}

/** The storey fills the view, the direction stays: on the way in and when the tile beside a drawing changes its width. */
export function fitPlan(storey: StoreyOption | null = usePlan2d.getState().storey): void {
  if (!storey) return;
  const { models, cameraCallbacks: cam } = get();
  const box = sectionRenderBounds(get());
  const ids = models.get(storey.info.modelId)?.ifcDataStore?.spatialHierarchy?.byStorey.get(storey.info.expressId) ?? [];
  if (ids.length > 0 && cam.frameEntities) cam.frameEntities(ids.map((id) => toGlobalIdFromModels(models, storey.info.modelId, id)));
  else if (box) void cam.frameBounds?.(box.min, box.max, { durationMs: CAMERA_MS });
}

/** A storey isolated in the tree would leave the plan of another storey empty: the isolation is let go. */
function releaseOtherStorey(storey: StoreyOption): void {
  const s = get();
  if (s.selectedStoreys.size === 0) return;
  const shown = [...s.selectedStoreys].some((id) => {
    const ref = s.resolveGlobalIdFromModels(id);
    return ref?.modelId === storey.info.modelId && ref.expressId === storey.info.expressId;
  });
  if (!shown) s.clearStoreySelection();
}

/** Click on 3D: the view from before, exactly. */
export const leavePlan = (): void => end({ cut: true, camera: true });

function end(back: { cut: boolean; camera: boolean }): void {
  const memo = before;
  stopWatch();
  dropPdf();
  before = null;
  const own = planeId !== null && get().sectionPlane.id === planeId;
  planeId = null;
  usePlan2d.setState({ storey: null, drawing: 'idle' });
  if (!memo) return;
  if (back.cut && own) {
    stopStoreyCutFollow();
    restoreCut(memo);
  }
  const s = get();
  // A view somebody else opened brings its own projection.
  if (back.camera || (back.cut && own)) s.setProjectionMode(memo.projection);
  if (back.camera && memo.viewpoint) s.cameraCallbacks.applyViewpoint?.(memo.viewpoint, true, CAMERA_MS);
  if (back.camera && memo.tool !== s.activeTool && s.activeTool === 'select') s.setActiveTool(memo.tool, 'programmatic');
}

function restoreCut(memo: Before): void {
  const planes = [memo.plane, ...memo.others];
  if (planes.some((p) => p.enabled || p.parked)) {
    get().installSectionPlanes(planes, 0);
    get().setSectionVisible(memo.cutVisible);
  } else {
    clearSectionCut(useViewerStore.getState);
  }
  if (memo.overlay !== get().drawing2DDisplayOptions.show3DOverlay) get().updateDrawing2DDisplayOptions({ show3DOverlay: memo.overlay });
}

function cameraDown(): boolean {
  const v = get().cameraCallbacks.getViewpoint?.();
  return !!v && looksDown(v.position, v.target, DOWN_COS);
}

/** Height of the horizontal cut in the scene (viewer Y, m); null without one. */
export function planCutY(s: State = get()): number | null {
  const plane = activeSectionPlane(s);
  if (!plane || plane.axis !== 'down' || plane.custom || plane.box) return null;
  const range = sectionAxisRange(sectionRenderBounds(s), 'down');
  return range ? percentToWorld(plane.position, range) : null;
}

/** The storey above is at least this much higher; a half landing or a second model's floor is not it. */
const NEXT_FLOOR_M = 1.5;
/** Height of a storey nothing is above, for the windows drawn in its plan. */
const LAST_STOREY_M = 3;

/** The heights the clean plan is made of; null outside 2D or without a horizontal cut. */
export function planLevels(s: State = get()): PlanLevels | null {
  const cutY = planCutY(s);
  const { storey } = usePlan2d.getState();
  if (cutY === null || !storey) return null;
  const floorY = storey.elevation - storeyFrameY(s, storey.info.modelId);
  const above = known.map((o) => o.elevation - storey.elevation).filter((h) => h >= NEXT_FLOOR_M);
  return { cutY, floorY, topY: floorY + (above.length > 0 ? Math.min(...above) : LAST_STOREY_M) };
}

/** One look per frame: cheap, and it sees only settled states, never the middle of a change of the cut. */
function check(): void {
  const s = get();
  if (s.workspaceMode === 'model') return end({ cut: true, camera: false });
  const plane = activeSectionPlane(s);
  if (!plane || plane.axis !== 'down' || plane.custom || plane.box) return end({ cut: false, camera: false });
  if (cameraDown()) armed = true;
  else if (armed) return end({ cut: true, camera: false });
  if (plane === seenPlane) return;
  seenPlane = plane;
  followCut(s);
}
let seenPlane: SectionPlane | null = null;

/** The person or a command moved the cut: the picker names the storey it runs through now. */
function followCut(s: State): void {
  const cutY = planCutY(s);
  const now = usePlan2d.getState().storey;
  const at = cutY === null || !now ? null : storeyAt(known, cutY + storeyFrameY(s, now.info.modelId));
  if (cutY !== null && at) {
    const cutM = toPlanCut(cutY + storeyFrameY(s, at.info.modelId) - at.elevation);
    if (cutM !== null && cutM !== usePlan2d.getState().cutM) usePlan2d.setState({ cutM });
  }
  if (!at || !now || at.guid === now.guid || Math.abs(at.elevation - now.elevation) < 0.01) return;
  usePlan2d.setState({ storey: at, lastGuid: at.guid });
  movePdf(at);
}

function watch(): void {
  if (watching !== null) return;
  seenPlane = null;
  const step = () => {
    watching = requestAnimationFrame(step);
    check();
  };
  watching = requestAnimationFrame(step);
  // The drawing can be turned on and off elsewhere too (the PDF menu, the AI): the plan over it follows.
  stopPdfSync = useAimUnderlays3d.subscribe(() => {
    const { storey, pdfUnder } = usePlan2d.getState();
    const id = storey && storeyPlanPdf(storey);
    const on = !!id && isOn(id);
    if (id) pdfWanted = on;
    if (on !== pdfUnder) usePlan2d.setState({ pdfUnder: on });
  });
}
let stopPdfSync: (() => void) | null = null;

function stopWatch(): void {
  if (watching !== null) cancelAnimationFrame(watching);
  watching = null;
  stopPdfSync?.();
  stopPdfSync = null;
  armed = false;
}

// --- the calibrated drawing under the cut ---

/** The calibrated floor plan of `storey`, also one bound to the same storey of another model. */
export const storeyPlanPdf = (storey: StoreyOption): string | null => planDrawing(storey)?.id ?? null;
const planDrawing = (storey: StoreyOption) => calibratedPlan([...get().underlayDrawings.values()], storey.guid, storey.elevation, isOn);

const isOn = (id: string) => {
  const u = useAimUnderlays3d.getState();
  return !u.hidden && u.overrides[id]?.visible === true;
};

/** Turn the storey's drawing under the cut on or off. False = the storey has no calibrated drawing. */
export function setPlanPdf(on: boolean): boolean {
  const { storey } = usePlan2d.getState();
  pdfWanted = on;
  if (!on) {
    const id = pdfId ?? (storey && storeyPlanPdf(storey));
    if (id) useAimUnderlays3d.getState().setUnderlayOn(id, false);
    pdfId = null;
    usePlan2d.setState({ pdfUnder: false });
    return true;
  }
  const id = storey && storeyPlanPdf(storey);
  if (!id) return false;
  if (!isOn(id)) {
    useAimUnderlays3d.getState().setUnderlayOn(id, true);
    pdfId = id;
  }
  usePlan2d.setState({ pdfUnder: true });
  return true;
}

/** Another storey: its drawing takes the place of the last one. */
function movePdf(storey: StoreyOption): void {
  const id = storeyPlanPdf(storey);
  if (pdfId && pdfId !== id) {
    useAimUnderlays3d.getState().setUnderlayOn(pdfId, false);
    pdfId = null;
  }
  // A storey without a drawing leaves the wish: the next storey with one shows it again (check 31 Dec, 26).
  if (pdfWanted && id) return void setPlanPdf(true);
  usePlan2d.setState({ pdfUnder: id !== null && isOn(id) });
}

function dropPdf(): void {
  pdfWanted = false;
  if (pdfId) useAimUnderlays3d.getState().setUnderlayOn(pdfId, false);
  pdfId = null;
  usePlan2d.setState({ pdfUnder: false });
}

// --- 3D tiles share one canvas ---

/** The canvas goes to another tile: its 2D is put aside, the scene itself is left alone. */
export function takePlan(): PlanSession | null {
  const { storey } = usePlan2d.getState();
  if (!storey || !before) return null;
  const session: PlanSession = { storey, before, pdfId };
  end({ cut: false, camera: false });
  return session;
}

/** The tile is back, its camera and cut already are: 2D goes on. */
export function givePlan(session: PlanSession): void {
  before = session.before;
  settleCut('select');
  usePlan2d.setState({ storey: session.storey, lastGuid: session.storey.guid });
  if (session.pdfId) setPlanPdf(true);
  watch();
}
