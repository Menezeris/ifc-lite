/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The clean floor plan of the 3D | 2D switch (AIM D-477) as numbers: the cut polygons and the lines under the cut of
 * every visible model, each with the global id of its element, so selection, colours and visibility stay those of the
 * model. Computed by ifc-lite's drawing generator from the elements near the cut only (measured on an office building: 934 of 4,829 meshes, the
 * same lines in half the time), in batches with a pause between them. Read back and instanced geometry come from the
 * drawing's own source. Finished sheets are kept, so going back to a storey draws at once.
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

/** How far below the cut the plan still shows edges: the floor and what stands on it, not the storey below. */
export const BELOW_CUT_M = 1.4;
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
export interface PlanPolygon { id: number; type: string; rings: PlanPoint[][] }
export interface PlanLine { id: number; a: PlanPoint; b: PlanPoint }
export interface PlanSheet {
  polygons: PlanPolygon[];
  /** Edges seen under the cut. */
  lines: PlanLine[];
  /** Outlines of cut surfaces that enclose nothing (an open shell). */
  cutLines: PlanLine[];
}

export class PlanTooBigError extends Error {}

type State = ReturnType<typeof useViewerStore.getState>;

const heights = new WeakMap<object, [number, number]>();
/** Lowest and highest vertex of a mesh in its own numbers (without `origin`), kept per vertex array. */
function meshHeights(positions: Float32Array): [number, number] {
  let h = heights.get(positions);
  if (!h) {
    h = [Infinity, -Infinity];
    for (let i = 1; i < positions.length; i += 3) {
      if (positions[i] < h[0]) h[0] = positions[i];
      if (positions[i] > h[1]) h[1] = positions[i];
    }
    heights.set(positions, h);
  }
  return h;
}

/** Does the mesh reach into the band the plan is made of? */
export function nearCut(mesh: Pick<MeshData, 'positions' | 'origin'>, cutY: number): boolean {
  const [low, high] = meshHeights(mesh.positions);
  const oy = mesh.origin?.[1] ?? 0;
  return low + oy <= cutY && high + oy >= cutY - BELOW_CUT_M;
}

export const isPlanType = (ifcType: string | undefined): boolean => !NOT_DRAWN.has((ifcType ?? '').toLowerCase());

/** The generator's drawing in the plan's own terms. */
export function toSheet(drawing: Pick<Drawing2D, 'cutPolygons' | 'lines'>): PlanSheet {
  const sheet: PlanSheet = { polygons: [], lines: [], cutLines: [] };
  for (const p of drawing.cutPolygons) {
    sheet.polygons.push({ id: p.entityId, type: p.ifcType, rings: [p.polygon.outer, ...p.polygon.holes] });
  }
  for (const l of drawing.lines) {
    if (l.visibility === 'hidden' || l.category === 'hidden' || l.category === 'annotation') continue;
    const line = { id: l.entityId, a: l.line.start, b: l.line.end };
    // An ordinary cut line is the outline of a polygon above.
    if (l.category !== 'cut') sheet.lines.push(line);
    else if (l.openSurfaceCut) sheet.cutLines.push(line);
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

/** Everything a sheet depends on; visibility, colours and selection are applied when it is drawn. */
export function sheetKey(s: State, cutY: number, retyped: RetypedClasses): string {
  const models = visibleGeometry(s).map(({ modelId, geometry }) => `${modelId}:${idOf(geometry)}:${geometry?.meshes.length ?? 0}`);
  return [cutY.toFixed(3), ...models, s.geometryContentVersion, s.mutationVersion, idOf(s.modelPlacement), idOf(s.typeVisibility), idOf(retyped),
    s.structuralViewMode, instancedEpoch()].join('|');
}

const pause = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

/** The same meshes in small batches, one element never split, with the page free to answer between them. */
export function inBatches(source: DrawingMeshSource, isCurrent: () => boolean, rest = pause): DrawingMeshSource {
  return {
    async *pass(kind) {
      for await (const batch of source.pass(kind)) {
        const sorted = batch.length > BATCH_MESHES ? [...batch].sort((a, b) => a.expressId - b.expressId) : batch;
        for (let from = 0; from < sorted.length;) {
          let to = Math.min(from + BATCH_MESHES, sorted.length);
          while (to < sorted.length && sorted[to].expressId === sorted[to - 1].expressId) to++;
          yield sorted.slice(from, to);
          from = to;
          await rest();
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

/**
 * Makes the sheet at `cutY`: `onSheet` gets the cut surfaces first and the full plan with the edges under it after.
 * Rejects with an AbortError once `isCurrent` says no, with `PlanTooBigError` above the size budget.
 */
export async function makeSheet(key: string, cutY: number, retypedClasses: RetypedClasses, isCurrent: () => boolean, onSheet: (sheet: PlanSheet) => void): Promise<void> {
  const s = useViewerStore.getState();
  const renderer = getGlobalRenderer();
  const epoch = instancedEpoch();
  assertInstancedReady(s, renderer);
  let meshes = visibleGeometry(s).flatMap(({ modelId, geometry }) => {
    const move = displayedTranslation(s.modelPlacement, modelId);
    return (geometry?.meshes ?? []).map((m) => placedMesh(m, move));
  });
  const byType = drawingMeshFilter({
    meshes, typeVisibility: s.typeVisibility, structuralViewMode: s.structuralViewMode, retypedClasses,
    hiddenIds: new Set(), isolatedIds: null, computedIsolatedIds: null,
  });
  // Released geometry is read back as a whole list, so only a resident one may be thinned out here.
  if (meshes.every(meshIsResident)) meshes = meshes.filter((m) => nearCut(m, cutY));
  if (meshes.reduce((sum, m) => sum + m.indices.length / 3, 0) > MAX_TRIANGLES) throw new PlanTooBigError();
  const scene = renderer?.getScene();
  const flat = new Set(meshes.map((m) => m.expressId));
  const wanted = (mesh: { expressId: number; ifcType?: string }) => {
    if (!isPlanType(mesh.ifcType) || !byType(mesh)) return false;
    if (flat.has(mesh.expressId)) return true;
    const box = scene?.getEntityBoundingBox(mesh.expressId);
    return !box || (box.min.y <= cutY && box.max.y >= cutY - BELOW_CUT_M);
  };
  const geometry = await liveDrawingGeometry(meshes, isCurrent, renderer);
  const source = inBatches(geometry.source(wanted, { instanced: true }), isCurrent);
  const generator = new Drawing2DGenerator();
  await generator.initialize();
  try {
    const config = createSectionConfig('y', cutY, { projectionDepth: BELOW_CUT_M, projectionBelowDepth: BELOW_CUT_M, projectionAboveDepth: 0 });
    const common = { includeHiddenLines: false, useGPU: false, mergeLines: true } as const;
    const cut = await generator.generateFromSource(source, config, { ...common, includeProjection: false, includeEdges: false });
    if (!isCurrent()) throw new DOMException('A newer plan replaced this one', 'AbortError');
    onSheet(toSheet(cut));
    await pause();
    const full = toSheet(await generator.generateFromSource(source, config, { ...common, includeProjection: true, includeEdges: true }));
    if (!isCurrent()) throw new DOMException('A newer plan replaced this one', 'AbortError');
    // A shard that arrived meanwhile may be missing: the caller starts again with the new key.
    if (instancedEpoch() === epoch) keep(key, full);
    onSheet(full);
  } finally {
    generator.dispose();
  }
}
