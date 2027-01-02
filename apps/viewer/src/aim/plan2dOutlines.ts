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
import type { PlanPoint } from './plan2dSheet.js';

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

/**
 * Footprint of one element from above, to mark what is not cut (a floor, a ceiling tile, a table): its visible edges alone
 * are interrupted wherever a wall stands on it. The meshes are listed on the first question only.
 */
export function footprints(meshes: () => readonly MeshData[], outline = bound): (id: number) => PlanPoint[][] {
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
    const rings = (byId.get(id) ?? []).flatMap((m) => provider(m, 'y', false)?.contours ?? [])
      .map((c) => Array.from({ length: Math.floor(c.length / 2) }, (_, i) => ({ x: c[2 * i], y: c[2 * i + 1] })));
    known.set(id, rings);
    return rings;
  };
}
