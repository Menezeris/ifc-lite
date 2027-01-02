/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The floor plan of 2D (AIM D-477) in the scene. Its cut surfaces take the clicks in both looks (`plan2dHit.ts`).
 * In the colours of the model the canvas holds only the selection, which would otherwise lie under the PDF.
 * The clean look is a canvas over the 3D one that never takes a click, painted in the very
 * frame the renderer draws, so it cannot lag behind a pan or a zoom. While it is on screen the renderer leaves the
 * model's surfaces out (`isolatedIds` empty) but still picks them: a click on a wall is the ordinary click of the
 * viewer. Without a drawing (being made for long, too big, failed) the model from above stays visible.
 */

import { useEffect, useMemo, useRef } from 'react';
import type { MeshData } from '@ifc-lite/geometry';
import { IfcTypeEnum, type SpatialNode } from '@ifc-lite/data';
import { getGlobalRenderer } from '@/hooks/useBCF';
import { useRetypedClasses } from '@/hooks/useViewerSelectors';
import { useInstancedDrawingRevision } from '@/lib/drawing/drawing-instanced-presence';
import { useViewerStore } from '@/store';
import { fromGlobalIdFromModels } from '@/store/globalId';
import { cutsRoom, spaceFootprint } from './aimRoomFill.js';
import { meshesOf } from './aimRoomMeshes.js';
import { planLevels } from './plan2d.js';
import { pickFromPlan } from './plan2dHit.js';
import { footprints } from './plan2dOutlines.js';
import { planTransform, type PlanToScreen } from './plan2dPick.js';
import { PlanPainter, type LabelBox, type PlanState, type RoomLabel } from './plan2dPaint.js';
import { PlanTooBigError, inPlan, keptSheet, makeSheet, placedMeshes, sheetKey, type PlanSheet } from './plan2dSheet.js';
import { setPlanFrame, usePlan2d } from './plan2dStore.js';

type State = ReturnType<typeof useViewerStore.getState>;

const PAPER: [number, number, number, number] = [1, 1, 1, 1];
/** The paper stays empty this long before the model comes back as the interim picture. */
const EMPTY_MS = 400;
/** A burst of edits makes one new drawing. */
const DEBOUNCE_MS = 150;
const STEP_M = 10;
const NO_IDS: ReadonlySet<number> = new Set();

/** Number and name of every room by its local id in one model. */
function roomNames(root: SpatialNode | undefined): Map<number, { number: string; name: string }> {
  const out = new Map<number, { number: string; name: string }>();
  const stack = root ? [root] : [];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node.type === IfcTypeEnum.IfcSpace) out.set(node.expressId, { number: node.name, name: node.longName ?? '' });
    stack.push(...node.children);
  }
  return out;
}

function roomLabels(state: State, meshes: ReadonlyMap<number, MeshData[]>, cutY: number): RoomLabel[] {
  const names = new Map<string, ReturnType<typeof roomNames>>();
  const labels: RoomLabel[] = [];
  for (const [id, parts] of meshes) {
    const ref = fromGlobalIdFromModels(state.models, id);
    const foot = ref && state.models.get(ref.modelId)?.visible !== false ? spaceFootprint(parts) : null;
    if (!ref || !foot || !cutsRoom(foot, cutY)) continue;
    let byModel = names.get(ref.modelId);
    if (!byModel) names.set(ref.modelId, (byModel = roomNames((state.models.get(ref.modelId)?.ifcDataStore ?? state.ifcDataStore)?.spatialHierarchy?.project)));
    const name = byModel.get(ref.expressId);
    if (!name) continue;
    const span = (k: 'x' | 'z') => {
      let [low, high] = [Infinity, -Infinity];
      for (const v of foot.triangles) { low = Math.min(low, v[k]); high = Math.max(high, v[k]); }
      return high - low;
    };
    labels.push({ id, at: { x: foot.anchor.x, y: foot.anchor.z }, size: { x: span('x'), y: span('z') }, ...name });
  }
  return labels;
}

/** What the painter needs in the frame; refs, because a frame is not a render of React. */
interface Shown { sheet: PlanSheet | null; painter: PlanPainter | null; cutY: number; floorY: number | null; labels: RoomLabel[]; written: readonly LabelBox[]; emptyUntil: number }

export function AimPlan2dLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shown = useRef<Shown>({ sheet: null, painter: null, cutY: 0, floorY: null, labels: [], written: [], emptyUntil: 0 });
  const models = useViewerStore((s) => s.models);
  const geometry = useViewerStore((s) => s.geometryResult);
  const content = useViewerStore((s) => s.geometryContentVersion);
  const mutations = useViewerStore((s) => s.mutationVersion);
  const placement = useViewerStore((s) => s.modelPlacement);
  const types = useViewerStore((s) => s.typeVisibility);
  const structural = useViewerStore((s) => s.structuralViewMode);
  const plane = useViewerStore((s) => s.sectionPlane);
  const storey = usePlan2d((s) => s.storey);
  const retyped = useRetypedClasses();
  const shards = useInstancedDrawingRevision();

  const wanted = useMemo(() => {
    const s = useViewerStore.getState();
    const levels = planLevels(s);
    return levels && { levels, key: sheetKey(s, levels, retyped) };
  }, [storey, models, geometry, content, mutations, placement, types, structural, plane, retyped, shards]);
  const key = wanted?.key ?? null;
  const cutY = wanted?.levels.cutY ?? null;

  const rooms = useMemo(() => meshesOf(useViewerStore.getState()), [models, geometry, content]);
  useEffect(() => {
    shown.current.labels = cutY === null ? [] : roomLabels(useViewerStore.getState(), rooms, cutY);
    getGlobalRenderer()?.requestRender();
  }, [rooms, cutY, mutations]);

  // The drawing of this cut: a kept one at once, else made in the background. The key holds everything of `wanted`.
  useEffect(() => {
    if (!wanted) return;
    const { key: made, levels } = wanted;
    const { cutY: at, floorY } = levels;
    const now = shown.current;
    // Another storey is another plan; after an edit or at another height of the cut the last plan stays until the whole new one is ready.
    if (now.floorY !== floorY) Object.assign(now, { sheet: null, painter: null, cutY: at, floorY, emptyUntil: performance.now() + EMPTY_MS });
    const show = (sheet: PlanSheet, full: boolean) => {
      now.sheet = sheet;
      now.cutY = at;
      now.painter = new PlanPainter(sheet, footprints(placedMeshes, (low, high, type) => (type === 'IfcSpace' ? low <= at && high >= at : inPlan([0, low, 0, 0, high, 0], type, levels))));
      usePlan2d.setState({ drawing: full ? 'ready' : 'updating' });
      getGlobalRenderer()?.requestRender();
    };
    const ready = keptSheet(made);
    if (ready) return show(ready, true);
    let current = true;
    const fresh = now.painter === null;
    usePlan2d.setState({ drawing: fresh ? 'working' : 'updating' });
    const start = setTimeout(() => {
      void makeSheet(made, levels, retyped, () => current, fresh, show).catch((error: unknown) => {
        if (!current) return;
        // Geometry still on its way to the graphics card comes with a new key; anything else is said in the bar.
        const waits = error instanceof Error && error.name === 'DrawingGeometryPendingError';
        if (!waits) now.sheet = now.painter = null;
        usePlan2d.setState({ drawing: waits ? (now.painter ? 'updating' : 'working') : error instanceof PlanTooBigError ? 'too-big' : 'failed' });
        if (!waits && !(error instanceof PlanTooBigError)) console.warn('[aim-plan-2d] the floor plan could not be drawn', error);
        getGlobalRenderer()?.requestRender();
      });
    }, now.painter ? DEBOUNCE_MS : 0);
    // The model comes back if the first drawing takes long.
    const interim = setTimeout(() => getGlobalRenderer()?.requestRender(), EMPTY_MS + 20);
    return () => { current = false; clearTimeout(start); clearTimeout(interim); };
  }, [key, retyped]);

  useEffect(() => {
    const renderer = getGlobalRenderer();
    if (!renderer) return;
    return pickFromPlan(renderer, () => {
      const { sheet, cutY: y, written } = shown.current;
      const toScreen = sheet && screenTransform(y);
      return toScreen ? { sheet, toScreen, cutY: y, labels: written, typeOf } : null;
    });
  }, []);

  const clean = usePlan2d((s) => s.look === 'clean');
  useEffect(() => {
    setPlanFrame((options) => {
      const canvas = canvasRef.current;
      const { painter, cutY: y, labels, emptyUntil } = shown.current;
      if (!canvas) return options;
      shown.current.written = [];
      if (!clean) {
        if (painter) paintFrame(canvas, painter, y, labels, true, options);
        else if (canvas.width > 0) canvas.width = 0;
        return options;
      }
      if (!painter && performance.now() > emptyUntil) {
        if (canvas.width > 0) canvas.width = 0;
        return options;
      }
      if (painter) shown.current.written = paintFrame(canvas, painter, y, labels, false, options);
      return { ...options, isolatedIds: new Set<number>(), selectedId: null, selectedIds: new Set<number>(), clearColor: PAPER, environment: undefined, capHighlight: null };
    });
    getGlobalRenderer()?.requestRender();
    return () => {
      setPlanFrame(null);
      if (canvasRef.current) canvasRef.current.width = 0;
      getGlobalRenderer()?.requestRender();
    };
  }, [clean]);

  return <canvas ref={canvasRef} className="absolute inset-0 size-full pointer-events-none" data-aim-plan-2d aria-hidden />;
}

/** Plan metres at the height of the cut to CSS px of the canvas, as the camera stands now. */
function screenTransform(y: number): PlanToScreen | null {
  const project = useViewerStore.getState().cameraCallbacks.projectToScreen;
  const target = getGlobalRenderer()?.getCamera().getTarget();
  if (!project || !target) return null;
  const at = { x: target.x, y: target.z };
  const point = (dx: number, dz: number) => project({ x: at.x + dx, y, z: at.y + dz });
  return planTransform(at, STEP_M, point(0, 0), point(STEP_M, 0), point(0, STEP_M));
}

/** IFC class of an element by its global id. */
function typeOf(id: number): string | undefined {
  const s = useViewerStore.getState();
  const ref = fromGlobalIdFromModels(s.models, id);
  return ((ref && s.models.get(ref.modelId)?.ifcDataStore) ?? s.ifcDataStore)?.entities.getTypeName(ref?.expressId ?? id) || undefined;
}

/** `marksOnly` = the model is on screen in its colours and only the selection goes over it. */
function paintFrame(canvas: HTMLCanvasElement, painter: PlanPainter, y: number, labels: readonly RoomLabel[], marksOnly: boolean, options: Parameters<Parameters<typeof setPlanFrame>[0] & object>[0]): LabelBox[] {
  const ratio = window.devicePixelRatio || 1;
  const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w; canvas.height = h;
    // The camera takes the new shape inside this frame, after us: the next one puts the plan right.
    requestAnimationFrame(() => getGlobalRenderer()?.requestRender());
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  const s = useViewerStore.getState();
  const m = screenTransform(y);
  if (!m) {
    ctx.clearRect(0, 0, w, h);
    return [];
  }
  const selected = new Set(options.selectedIds ?? []);
  if (options.selectedId != null) selected.add(options.selectedId);
  const rooms = labels.filter((l) => !s.hiddenEntities.has(l.id));
  const state: PlanState = {
    hidden: options.hiddenIds ?? null, isolated: options.isolatedIds ?? null, ghostExcept: options.ghostExceptIds ?? null,
    selected: selected.size > 0 ? selected : NO_IDS, rooms: new Set(rooms.flatMap((l) => (selected.has(l.id) ? [l.id] : []))), colors: getGlobalRenderer()?.getScene().getColorOverrides() ?? null,
  };
  if (!marksOnly) return painter.paint(ctx, m, ratio, state, usePlan2d.getState().pdfUnder, rooms);
  painter.mark(ctx, m, ratio, state);
  return [];
}
