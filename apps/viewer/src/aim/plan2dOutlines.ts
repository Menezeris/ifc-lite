/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Whole outlines of furniture, sanitary ware, railings and other fittings in the clean plan (AIM D-488; Samuel 1 Jan: no dashed
 * lines). The edges of a rounded mesh come out in pieces: some are no silhouette by a hair, others are hidden by the
 * object's own surface. ifc-lite's footprint of the mesh is one closed ring and is never hidden by the object itself.
 * What the building is made of keeps its edges, because a stair is its steps and not just its outline.
 */

import * as IfcWasm from '@ifc-lite/wasm';
import type { Drawing2DGenerator } from '@ifc-lite/drawing-2d';
import type { MeshData } from '@ifc-lite/geometry';
import { createMeshOutlineProvider, type MeshOutline2dFn } from '@/hooks/meshOutlineProvider';
import { wasmLoaded } from '@/lib/wasm/ensure-wasm';
import type { PlanLine, PlanPoint } from './plan2dSheet.js';

type OutlineProvider = NonNullable<NonNullable<Parameters<Drawing2DGenerator['generateFromSource']>[2]>['outlineProvider']>;

const BUILT = /^ifc(wall|slab|stair|ramp|roof|covering|beam|column|member|plate|curtainwall|window|door|footing|pile|buildingelementp|builtelement|chimney|civilelement|site|geographic|transportelement|earthworks|pavement|kerb|course)/i;

/** Drawn by its outline only? */
export const isFitting = (ifcType: string | undefined): boolean => !!ifcType && !BUILT.test(ifcType);

const bound: MeshOutline2dFn | undefined = 'meshOutline2d' in IfcWasm ? IfcWasm.meshOutline2d : undefined;

/** For the generator; without the function in the wasm build everything keeps its edges. */
export function fittingOutlines(outline = bound): OutlineProvider | undefined {
  if (!outline) return undefined;
  const provider = createMeshOutlineProvider(outline);
  return (mesh, axis, flipped) => (isFitting(mesh.ifcType) ? provider(mesh, axis, flipped) : null);
}

/** One closed outline of a mesh seen from above and the heights it takes. */
function outlineOf(provider: ReturnType<typeof createMeshOutlineProvider>, mesh: MeshData): { rings: PlanPoint[][]; low: number; high: number } | null {
  const made = provider(mesh, 'y', false);
  return made && {
    rings: made.contours.map((c) => Array.from({ length: Math.floor(c.length / 2) }, (_, i) => ({ x: c[2 * i], y: c[2 * i + 1] }))),
    low: made.axisMin, high: made.axisMax,
  };
}

/** Cracks between the parts of one element up to twice this wide are closed. */
const CRACK_M = 0.002;
/** An outline of more points than this is no room or floor: it stays as it came. */
const MAX_POINTS = 2000;

/** A thin strip over the edge, counter-clockwise as the union wants it. */
function strip(a: PlanPoint, b: PlanPoint): PlanPoint[] {
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  const [x, y] = long > 0 ? [((b.x - a.x) / long) * CRACK_M, ((b.y - a.y) / long) * CRACK_M] : [CRACK_M, 0];
  return [{ x: a.x - x + y, y: a.y - y - x }, { x: b.x + x + y, y: b.y + y - x }, { x: b.x + x - y, y: b.y + y + x }, { x: a.x - x - y, y: a.y - y + x }];
}

/** Parts of one element as one area: a room with doors comes out of the mesh in strips with lines between them. */
function joined(rings: PlanPoint[][]): PlanPoint[][] {
  if (rings.reduce((sum, r) => sum + r.length, 0) > MAX_POINTS || !('resolve2d' in IfcWasm) || !wasmLoaded()) return rings;
  const all = [...rings, ...rings.flatMap((ring) => ring.map((a, i) => strip(a, ring[(i + 1) % ring.length])))];
  const soup = new IfcWasm.Contours2D(Float64Array.from(all.flatMap((r) => r.flatMap((p) => [p.x, p.y]))), Uint32Array.from(all, (r) => r.length));
  try {
    const whole = IfcWasm.resolve2d(soup);
    try {
      const coords = whole.coords();
      let at = 0;
      return Array.from(whole.ringLengths(), (n) => Array.from({ length: n }, () => ({ x: coords[at++], y: coords[at++] })));
    } finally {
      whole.free();
    }
  } catch (error) {
    console.warn('[aim-plan-2d] the parts of an outline could not be joined', error);
    return rings;
  } finally {
    soup.free();
  }
}

/**
 * Footprint of one element from above, to mark what is not cut (a floor, a room, a table): its visible edges alone
 * are interrupted wherever a wall stands on it. Empty for what is not in this plan (`inPlan` of its heights).
 * The meshes are listed on the first question only.
 */
export function footprints(meshes: () => readonly MeshData[], inPlan: (low: number, high: number, ifcType: string | undefined) => boolean, outline = bound): (id: number) => PlanPoint[][] {
  const provider = outline && createMeshOutlineProvider(outline);
  const known = new Map<number, PlanPoint[][]>();
  let byId: Map<number, MeshData[]> | null = null;
  return (id) => {
    const had = known.get(id);
    if (had || !provider) return had ?? [];
    if (!byId) {
      byId = new Map();
      for (const m of meshes()) byId.set(m.expressId, [...byId.get(m.expressId) ?? [], m]);
    }
    const own = byId.get(id) ?? [];
    const parts = own.flatMap((m) => outlineOf(provider, m) ?? []);
    const rings = parts.length > 0 && inPlan(Math.min(...parts.map((p) => p.low)), Math.max(...parts.map((p) => p.high)), own[0].ifcType) ? joined(parts.flatMap((p) => p.rings)) : [];
    known.set(id, rings);
    return rings;
  };
}

/**
 * The faces of walls that go on over the cut. Where a door or a hole interrupts the cut wall they run across the opening,
 * as an architect draws it; elsewhere the cut wall covers them.
 */
export function wallFaces(walls: readonly MeshData[], cutY: number, outline = bound): PlanLine[] {
  const provider = outline && createMeshOutlineProvider(outline);
  if (!provider) return [];
  return walls.flatMap((m) => {
    const made = outlineOf(provider, m);
    if (!made || made.low > cutY || made.high <= cutY) return [];
    return made.rings.flatMap((ring) => ring.map((a, i): PlanLine => ({ id: m.expressId, a, b: ring[(i + 1) % ring.length], kind: 'opening' })));
  });
}
