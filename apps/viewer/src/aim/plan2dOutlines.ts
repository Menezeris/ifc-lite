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
import { createMeshOutlineProvider, type MeshOutline2dFn } from '@/hooks/meshOutlineProvider';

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
