/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What Home, Fit and `SET_CAMERA` frame while the models carry no geometry yet (AIM D-303): the light IFC of a drawing
 * package starts as storeys only, and what the person checks are its drawings on their storeys.
 */

import { placementWorldCorners, type DrawingPlacement, type Vec3 } from '@ifc-lite/drawing-underlay';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { useViewerStore } from '../store/index.js';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { underlayIn3d } from './underlaysPlan.js';

export interface UnderlayBox { min: Vec3; max: Vec3 }

/** The box around placed drawings in the viewer world; null without any. */
export function placementsBox(placements: readonly DrawingPlacement[], offset: Vec3): UnderlayBox | null {
  const corners = placements.flatMap((p) => {
    const c = placementWorldCorners(p, offset);
    return [c.tl, c.tr, c.br, c.bl];
  });
  if (corners.length === 0) return null;
  const along = (pick: (...v: number[]) => number): Vec3 => ({
    x: pick(...corners.map((c) => c.x)), y: pick(...corners.map((c) => c.y)), z: pick(...corners.map((c) => c.z)),
  });
  return { min: along(Math.min), max: along(Math.max) };
}

/** The box of the drawings shown in 3D when no loaded model has geometry; null = frame the models as usual. */
export function aimUnderlayBox(): UnderlayBox | null {
  const { models, underlayDrawings } = useViewerStore.getState();
  const results = [...models.values()].map((m) => m.geometryResult);
  if (results.some((g) => (g?.totalTriangles ?? 0) > 0 || (g?.meshes.length ?? 0) > 0)) return null;
  const { hidden, overrides } = useAimUnderlays3d.getState();
  const shown = [...underlayDrawings.values()].flatMap((d) => {
    const placement = d.placement && underlayIn3d(d.placement, overrides[d.id], hidden);
    return placement?.visible ? [placement] : [];
  });
  // Plans say where the building is; sections and elevations reach far beyond it on their sheets.
  const plans = shown.filter((p) => !p.plane);
  return placementsBox(plans.length > 0 ? plans : shown, totalYupOffset(results.find((g) => g?.coordinateInfo)?.coordinateInfo));
}
