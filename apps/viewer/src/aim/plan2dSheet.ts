/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The clean floor plan of the 3D | 2D switch (AIM D-477) as numbers: the cut polygons and the lines under the cut of
 * every visible model, each with the global id of its element, so selection, colours and visibility stay those of the
 * model. Computed by ifc-lite's drawing generator from the elements near the cut only (measured on an office building: 934 of 4,829 meshes, the
 * same lines in half the time), in batches with a pause between them. Read back and instanced geometry come from the
 * drawing's own source. Finished sheets are kept, so going back to a storey draws at once.
 * The plan looks from the cut down to the floor and a little under it (D-488), so sills, stairs and the edge of a
 * terrace are in it; what lies under a floor is hidden. Doors and high windows: `plan2dOpenings.ts`.
 */

import { Drawing2DGenerator, createSectionConfig, type Drawing2D, type DrawingMeshSource } from '@ifc-lite/drawing-2d';
import type { MeshData } from '@ifc-lite/geometry';
import { useViewerStore } from '@/store';
import { getGlobalRenderer } from '@/hooks/useBCF';
import { assertInstancedReady, instancedEpoch } from '@/lib/drawing/drawing-instanced-presence';
import { drawingMeshFilter, liveDrawingGeometry } from '@/lib/drawing/drawing-geometry-context';
import { meshIsResident } from '@/lib/geometry-backing/geometry-readback';
import type { RetypedClasses } from '@/store/typeVisibilityFilter';
import { displayedTranslation } from '@/lib/model-placement/state';
import { placedMesh } from '@/lib/model-placement/placed-geometry';
import { fromGlobalIdFromModels } from '@/store/globalId';
import { fittingOutlines, wallFaces } from './plan2dOutlines.js';
import { ensureWasm } from '@/lib/wasm/ensure-wasm';
import { doorOperation, doorSymbols, doorZones, highWindow, inFrame, isDoor, isWallLike, isWindow, overFrame, windowCuts, type Box, type HighWindow } from './plan2dOpenings.js';

/** Heights of one plan in the scene (viewer Y, m). `topY` = the next floor: windows up there belong to another plan. */
export interface PlanLevels { cutY: number; floorY: number; topY: number }
/** How far under the floor the plan still looks: outdoor stairs and a terrace, not the storey below. */
export const UNDER_FLOOR_M = 1.2;
/** An edge of a wall this far above the floor is a sill, not the line where the wall stands. */
const SILL_FROM_M = 0.05;
/** Above this many triangles near the cut the drawing would hold the page for seconds: the model stays in its colours. */
export const MAX_TRIANGLES = 1_500_000;
const BATCH_MESHES = 120;
const KEPT_SHEETS = 8;

/** Never part of a plan: volumes without matter and what only cuts other elements. */
const NOT_DRAWN = new Set([
  'ifcspace', 'ifcspatialzone', 'ifczone', 'ifcopeningelement', 'ifcvirtualelement', 'ifcannotation', 'ifcgrid', 'ifcsite', 'ifcgeographicelement',
]);

export interface PlanPoint { x: number; y: number }
/** One cut surface: the outline and its holes in plan metres (x = scene x, y = scene z). */
export interface PlanPolygon {
  id: number;
  type: string;
  rings: PlanPoint[][];
  /** A door drawn by its symbol: the body takes clicks, the selection and colours, but is not drawn itself. */
  quiet?: true;
}
/** `sill` = the edge of a wall under a window, `symbol` = leaf and arc of a door; both are drawn over the walls. `opening` = the face of a
 * wall across a door, drawn under them. */
export interface PlanLine { id: number; a: PlanPoint; b: PlanPoint; kind?: 'sill' | 'symbol' | 'opening' }
export interface PlanSheet {
  polygons: PlanPolygon[];
  /** Edges seen under the cut. */
  lines: PlanLine[];
  /** Outlines of cut surfaces that enclose nothing (an open shell). */
  cutLines: PlanLine[];
  /** Openings of windows above the cut: inside a frame the walls are drawn as they stand at the window. */
  high: { frames: { id: number; ring: PlanPoint[] }[]; walls: PlanPolygon[] };
  /** Where a click means a door although it hits none of its lines. */
  doors?: { id: number; ring: PlanPoint[] }[];
}

export class PlanTooBigError extends Error {}

type State = ReturnType<typeof useViewerStore.getState>;

const boxes = new WeakMap<object, Box>();
/** Scene box of a mesh; its own numbers (without `origin`) are kept per vertex array. */
function meshBox({ positions, origin }: Pick<MeshData, 'positions' | 'origin'>): Box {
  let b = boxes.get(positions);
  if (!b) {
    const own: [number, number, number, number, number, number] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i++) {
      const k = i % 3;
      if (positions[i] < own[k]) own[k] = positions[i];
      if (positions[i] > own[k + 3]) own[k + 3] = positions[i];
    }
    boxes.set(positions, (b = own));
  }
  const [x, y, z] = origin ?? [0, 0, 0];
  return [b[0] + x, b[1] + y, b[2] + z, b[3] + x, b[4] + y, b[5] + z];
}

const join = (a: Box | undefined, b: Box): Box => (a
  ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])]
  : b);

/** Does the element reach into the band the plan is made of? A foundation under the floor never does. */
export function inPlan(box: Box, ifcType: string | undefined, { cutY, floorY }: PlanLevels): boolean {
  if (box[1] > cutY) return false;
  return box[4] >= (/^ifc(footing|pile)/i.test(ifcType ?? '') ? floorY + SILL_FROM_M : floorY - UNDER_FLOOR_M);
}

/** A window of this storey that the cut runs under. */
export const isHighWindow = (box: Box, ifcType: string | undefined, { cutY, topY }: PlanLevels): boolean =>
  isWindow(ifcType) && box[1] > cutY && box[1] < topY;

export const isPlanType = (ifcType: string | undefined): boolean => !NOT_DRAWN.has((ifcType ?? '').toLowerCase());

/** The generator's drawing in the plan's own terms; an edge of a wall less than `sillDepth` under the cut is a sill. */
export function toSheet(drawing: Pick<Drawing2D, 'cutPolygons' | 'lines'>, sillDepth = 0): PlanSheet {
  const sheet: PlanSheet = { polygons: [], lines: [], cutLines: [], high: { frames: [], walls: [] } };
  for (const p of drawing.cutPolygons) {
    sheet.polygons.push({ id: p.entityId, type: p.ifcType, rings: [p.polygon.outer, ...p.polygon.holes] });
  }
  for (const l of drawing.lines) {
    if (l.visibility === 'hidden' || l.category === 'hidden' || l.category === 'annotation') continue;
    const line: PlanLine = { id: l.entityId, a: l.line.start, b: l.line.end };
    // An ordinary cut line is the outline of a polygon above.
    if (l.category !== 'cut') {
      if (isWallLike(l.ifcType) && Math.max(l.depth, l.depthEnd ?? l.depth) < sillDepth) line.kind = 'sill';
      sheet.lines.push(line);
    } else if (l.openSurfaceCut) sheet.cutLines.push(line);
  }
  return sheet;
}

const ids = new WeakMap<object, number>();
let nextId = 0;
const idOf = (o: object | null | undefined): number => {
  if (!o) return 0;
  let id = ids.get(o);
  if (id === undefined) ids.set(o, (id = ++nextId));
  return id;
};

const visibleGeometry = (s: State) => (s.models.size === 0
  ? [{ modelId: 'legacy', geometry: s.geometryResult }]
  : [...s.models].filter(([, m]) => m.visible).map(([modelId, m]) => ({ modelId, geometry: m.geometryResult })));

/** Meshes of the visible models where the models stand. */
export const placedMeshes = (s: State = useViewerStore.getState()): MeshData[] => visibleGeometry(s).flatMap(({ modelId, geometry }) => {
  const move = displayedTranslation(s.modelPlacement, modelId);
  return (geometry?.meshes ?? []).map((m) => placedMesh(m, move));
});

/** Everything a sheet depends on; visibility, colours and selection are applied when it is drawn. */
export function sheetKey(s: State, { cutY, floorY, topY }: PlanLevels, retyped: RetypedClasses): string {
  const models = visibleGeometry(s).map(({ modelId, geometry }) => `${modelId}:${idOf(geometry)}:${geometry?.meshes.length ?? 0}`);
  return [cutY.toFixed(3), floorY.toFixed(3), topY.toFixed(3), ...models, s.geometryContentVersion, s.mutationVersion, idOf(s.modelPlacement), idOf(s.typeVisibility), idOf(retyped),
    s.structuralViewMode, instancedEpoch()].join('|');
}

const pause = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });
/** Work between two pauses. One costs some 4 ms, and the source gives every instanced duct alone: a pause after each took 12 of 14 s. */
const WORK_MS = 24;

/** The same meshes in small batches, one element never split, with the page free to answer between them. */
export function inBatches(source: DrawingMeshSource, isCurrent: () => boolean, rest = pause, now = () => performance.now()): DrawingMeshSource {
  let since = now();
  return {
    async *pass(kind) {
      for await (const batch of source.pass(kind)) {
        const sorted = batch.length > BATCH_MESHES ? [...batch].sort((a, b) => a.expressId - b.expressId) : batch;
        for (let from = 0; from < sorted.length;) {
          let to = Math.min(from + BATCH_MESHES, sorted.length);
          while (to < sorted.length && sorted[to].expressId === sorted[to - 1].expressId) to++;
          yield sorted.slice(from, to);
          from = to;
          if (now() - since > WORK_MS) {
            await rest();
            since = now();
          }
          if (!isCurrent()) throw new DOMException('A newer plan replaced this one', 'AbortError');
        }
      }
    },
  };
}

const kept = new Map<string, PlanSheet>();
/** A finished sheet of these inputs. */
export const keptSheet = (key: string): PlanSheet | undefined => kept.get(key);

function keep(key: string, sheet: PlanSheet): void {
  kept.delete(key);
  kept.set(key, sheet);
  for (const old of kept.keys()) {
    if (kept.size <= KEPT_SHEETS) break;
    kept.delete(old);
  }
}

const aborted = () => new DOMException('A newer plan replaced this one', 'AbortError');

async function collect(source: DrawingMeshSource): Promise<MeshData[]> {
  const out: MeshData[] = [];
  for await (const batch of source.pass('geometry')) out.push(...batch);
  return out;
}

/** How a door of any loaded model opens, by its global id. */
function operationOf(s: State, id: number): string | null {
  const ref = fromGlobalIdFromModels(s.models, id);
  const store = ref ? s.models.get(ref.modelId)?.ifcDataStore : s.ifcDataStore;
  return store ? doorOperation(store, ref?.expressId ?? id) : null;
}

/**
 * Makes the sheet of `levels`: with `cutFirst` `onSheet` gets the cut surfaces alone before the full plan with the edges under it.
 * Rejects with an AbortError once `isCurrent` says no, with `PlanTooBigError` above the size budget.
 */
export async function makeSheet(key: string, levels: PlanLevels, retypedClasses: RetypedClasses, isCurrent: () => boolean, cutFirst: boolean, onSheet: (sheet: PlanSheet, full: boolean) => void): Promise<void> {
  const { cutY, floorY } = levels;
  const s = useViewerStore.getState();
  const renderer = getGlobalRenderer();
  const epoch = instancedEpoch();
  assertInstancedReady(s, renderer);
  let meshes = placedMeshes(s);
  const byType = drawingMeshFilter({
    meshes, typeVisibility: s.typeVisibility, structuralViewMode: s.structuralViewMode, retypedClasses,
    hiddenIds: new Set(), isolatedIds: null, computedIsolatedIds: null,
  });
  const flat = new Map<number, Box>();
  for (const m of meshes) if (meshIsResident(m)) flat.set(m.expressId, join(flat.get(m.expressId), meshBox(m)));
  const scene = renderer?.getScene();
  /** null = not known, the element takes part. */
  const boxOf = (id: number): Box | null => {
    const own = flat.get(id);
    if (own && own[1] <= own[4]) return own;
    const box = scene?.getEntityBoundingBox(id);
    return box ? [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z] : null;
  };
  type Part = { expressId: number; ifcType?: string };
  const drawn = (m: Part) => isPlanType(m.ifcType) && byType(m);
  const near = (m: Part) => { const box = boxOf(m.expressId); return !box || inPlan(box, m.ifcType, levels); };
  const high = (m: Part) => { const box = isWindow(m.ifcType) ? boxOf(m.expressId) : null; return box !== null && isHighWindow(box, m.ifcType, levels); };
  // Released geometry is read back as a whole list, so only a resident one may be thinned out here.
  if (meshes.every(meshIsResident)) meshes = meshes.filter((m) => near(m) || high(m));
  if (meshes.reduce((sum, m) => sum + m.indices.length / 3, 0) > MAX_TRIANGLES) throw new PlanTooBigError();
  const geometry = await liveDrawingGeometry(meshes, isCurrent, renderer);
  const source = (wanted: (m: Part) => boolean) => inBatches(geometry.source((m) => drawn(m) && wanted(m), { instanced: true }), isCurrent);
  // A model opened from the browser's cache never started the module the outlines come from. Without it: plain edges.
  await ensureWasm().catch((error: unknown) => console.warn('[aim-plan-2d] outlines are not available', error));
  const generator = new Drawing2DGenerator();
  await generator.initialize();
  try {
    const draw = (from: DrawingMeshSource, y: number, below: number, edges: boolean, hidden = false) => generator.generateFromSource(
      from, createSectionConfig('y', y, { projectionDepth: below, projectionBelowDepth: below, projectionAboveDepth: 0, clipProjectionBands: true }),
      { includeHiddenLines: hidden, useGPU: false, mergeLines: true, includeProjection: edges, includeEdges: edges, outlineProvider: edges ? fittingOutlines() : undefined },
    );
    const below = Math.max(cutY - floorY, 0) + UNDER_FLOOR_M;
    if (cutFirst) {
      const cut = await draw(source(near), cutY, below, false);
      if (!isCurrent()) throw aborted();
      onSheet(toSheet(cut), false);
      await pause();
    }
    const seen = await draw(source(near), cutY, below, true, true);
    const full = toSheet(seen, cutY - floorY - SILL_FROM_M);

    const doors = (await collect(source((m) => isDoor(m.ifcType) && near(m))));
    const symbols = await doorSymbols(doors, cutY, (id) => operationOf(s, id));
    swingDoors(full, symbols);
    full.doors = doorZones(doors, symbols);
    full.lines.push(...wallFaces(await collect(source((m) => /^ifcwall/i.test(m.ifcType ?? '') && near(m))), cutY));

    const windows = new Map<number, MeshData[]>();
    for (const m of await collect(source(high))) windows.set(m.expressId, [...windows.get(m.expressId) ?? [], m]);
    const openings = [...windows.values()].map(highWindow).filter((w): w is HighWindow => w !== null);
    for (const at of windowCuts(openings)) {
      const ids = new Set(at.windows.map((w) => w.id));
      const around = (m: Part) => {
        if (ids.has(m.expressId)) return true;
        const box = isWallLike(m.ifcType) ? boxOf(m.expressId) : null;
        return box !== null && box[1] <= at.y && box[4] >= cutY && at.windows.some((w) => overFrame(box, w.frame));
      };
      const depth = at.y - Math.min(...at.windows.map((w) => w.low)) + SILL_FROM_M;
      addHighWindows(full, toSheet(await draw(source(around), at.y, depth, true), Infinity), at.windows);
    }
    if (!isCurrent()) throw aborted();
    // A shard that arrived meanwhile may be missing: the caller starts again with the new key.
    if (instancedEpoch() === epoch) keep(key, full);
    onSheet(full, true);
  } finally {
    generator.dispose();
  }
}

/** The symbol stands for the door: its own edges go, its cut body stays for clicks and colours. */
export function swingDoors(sheet: PlanSheet, symbols: readonly PlanLine[]): void {
  const swung = new Set(symbols.map((l) => l.id));
  if (swung.size === 0) return;
  for (const p of sheet.polygons) if (swung.has(p.id)) p.quiet = true;
  sheet.lines = [...sheet.lines.filter((l) => !swung.has(l.id)), ...symbols];
}

/** The windows of a second, higher cut with the walls around them and the edges of their sills. */
export function addHighWindows(sheet: PlanSheet, upper: PlanSheet, windows: readonly HighWindow[]): void {
  const ids = new Set(windows.map((w) => w.id));
  for (const p of upper.polygons) (ids.has(p.id) ? sheet.polygons : sheet.high.walls).push(p);
  sheet.high.frames.push(...windows.map((w) => ({ id: w.id, ring: w.frame })));
  for (const l of upper.lines) if (windows.some((w) => inFrame(w.frame, l.a) && inFrame(w.frame, l.b))) sheet.lines.push({ ...l, kind: 'sill' });
}
