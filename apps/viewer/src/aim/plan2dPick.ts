/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Pure choices of the 3D | 2D switch (AIM D-477): which storey a click on 2D opens, which storey a cut height
 * belongs to and which calibrated drawing lies under it. No store, for the tests.
 */

/** A storey as the pickers list it; `elevation` is its floor in metres (IFC, unless said otherwise). */
export interface PlanLevel {
  guid: string;
  name: string;
  elevation: number;
}

/** Two models of one building draw the same storey at nearly the same height (`collectStoreys` merges within this). */
export const SAME_STOREY_M = 0.5;

/** 1NP, 1.NP, 1. NP, 1st floor, ground floor, přízemí, prízemie. */
const GROUND_NAME = /^\s*(0*1\s*\.?\s*np\b|1st floor|ground floor|p[rř][ií]zem)/i;

/** The storey for a click on 2D without a pick in the tree: shown last, else the ground floor, else the lowest above
 *  the building's zero (`elevation` counted from there). */
export function defaultStorey<T extends PlanLevel>(storeys: readonly T[], lastGuid: string | null): T | null {
  const last = lastGuid ? storeys.find((s) => s.guid === lastGuid) : undefined;
  if (last) return last;
  const ground = storeys.find((s) => GROUND_NAME.test(s.name));
  if (ground) return ground;
  const rising = [...storeys].sort((a, b) => a.elevation - b.elevation);
  return rising.find((s) => s.elevation >= -SAME_STOREY_M) ?? rising[rising.length - 1] ?? null;
}

/** The storey a horizontal cut at the height `cutZ` runs through: the highest floor below it. */
export function storeyAt<T extends PlanLevel>(storeys: readonly T[], cutZ: number): T | null {
  let best: T | null = null;
  for (const s of storeys) if (s.elevation <= cutZ + 0.01 && (!best || s.elevation > best.elevation)) best = s;
  return best;
}

/** The listed storey for a storey of any model: itself, else the one another model has at the same height. */
export function sameStorey<T extends PlanLevel>(storeys: readonly T[], guid: string | null, elevation: number | null): T | null {
  const own = guid ? storeys.find((s) => s.guid === guid) : undefined;
  if (own) return own;
  if (elevation === null) return null;
  let best: T | null = null;
  for (const s of storeys) {
    const gap = Math.abs(s.elevation - elevation);
    if (gap <= SAME_STOREY_M && (!best || gap < Math.abs(best.elevation - elevation))) best = s;
  }
  return best;
}

/** A drawing of the viewer with its calibration, as `underlayDrawings` holds it. */
export interface PlanDrawing {
  id: string;
  placement: { plane?: unknown; storeyGuid: string; storeyZ: number; affine?: readonly number[] } | null;
}

/** The calibrated floor plan of a storey; `floorZ` = its floor in IFC metres, for a storey of another model. */
export function calibratedPlan<T extends PlanDrawing>(drawings: readonly T[], guid: string, floorZ: number | null): T | null {
  const plans = drawings.filter((d) => d.placement !== null && !d.placement.plane);
  return plans.find((d) => d.placement?.storeyGuid === guid)
    ?? (floorZ === null ? undefined : plans.find((d) => d.placement !== null && Math.abs(d.placement.storeyZ - floorZ) <= SAME_STOREY_M))
    ?? null;
}

/** The scene direction (viewer x, z) that is up on the sheet, so the plan stands the way its drawing is printed.
 *  Without a calibrated drawing up is the model's own +Y, the way it was drawn. */
export function sheetUp(affine: readonly number[] | undefined): { x: number; z: number } {
  const [, east = 0, , , north = 1] = affine ?? [];
  const size = Math.hypot(east, north);
  return size > 0 && Number.isFinite(size) ? { x: east / size, z: -north / size } : { x: 0, z: -1 };
}

/** 2D (plan metres) to the screen (CSS px): the six numbers of `CanvasRenderingContext2D.setTransform`. */
export type PlanToScreen = [number, number, number, number, number, number];

/** The transform from three projected points: the origin, `step` metres along plan x and `step` along plan y. */
export function planTransform(
  at: { x: number; y: number }, step: number,
  o: { x: number; y: number } | null, x: { x: number; y: number } | null, y: { x: number; y: number } | null,
): PlanToScreen | null {
  if (!o || !x || !y) return null;
  const [a, b, c, d] = [(x.x - o.x) / step, (x.y - o.y) / step, (y.x - o.x) / step, (y.y - o.y) / step];
  const m: PlanToScreen = [a, b, c, d, o.x - a * at.x - c * at.y, o.y - b * at.x - d * at.y];
  return m.every(Number.isFinite) && Math.abs(a * d - b * c) > 1e-9 ? m : null;
}
