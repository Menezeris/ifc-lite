/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Which floor plans lie under the place of a 360 photo (AIM D-371): the storey the photo was taken on, its calibrated
 * plans first, the plans of the other storeys after them. Without a store and React, AimPhotoUnderlay.tsx shows it.
 */

import { groupUnderlaysByStorey, type UnderlayGroup, type UnderlayGroupInput, type UnderlayStoreyRef } from './underlayGroups.js';

/** A photo taken on the floor itself still belongs to that storey (m). */
const FLOOR_TOLERANCE_M = 0.3;

/** The storey whose floor is the nearest one below the eye; the lowest storey for a place below all of them. */
export function storeyBelow<T extends { elevation: number }>(storeys: readonly T[], eyeElevation: number): T | null {
  const sorted = [...storeys].sort((a, b) => a.elevation - b.elevation);
  return sorted.filter((s) => s.elevation <= eyeElevation + FLOOR_TOLERANCE_M).at(-1) ?? sorted[0] ?? null;
}

/** Placed floor plans by storey, the storey of the photo first. Sections and drawings without a place are left out. */
export function plansForPhoto<T extends UnderlayGroupInput>(
  drawings: readonly T[],
  storeys: readonly UnderlayStoreyRef[],
  eyeElevation: number | null,
): { here: T[]; groups: UnderlayGroup<T>[] } {
  const groups = groupUnderlaysByStorey(drawings, storeys).filter((g) => g.kind === 'storey');
  // Storeys of several models share a floor under different GlobalIds, so the height decides, not the id.
  const withPlans = groups.flatMap((g) => (g.storey ? [g.storey] : []));
  const own = eyeElevation === null ? null : storeyBelow(storeys, eyeElevation);
  const mine = own && withPlans.find((s) => Math.abs(s.elevation - own.elevation) <= FLOOR_TOLERANCE_M);
  if (!mine) return { here: [], groups };
  const first = groups.filter((g) => g.storey === mine);
  return { here: first.flatMap((g) => g.items), groups: [...first, ...groups.filter((g) => g.storey !== mine)] };
}
