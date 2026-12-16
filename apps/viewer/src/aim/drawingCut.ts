/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Rez podľa výkresu" (Samuel 16 Dec): a real horizontal section 1 m above the storey the drawing is calibrated to
 * (`placement.storeyGuid`, D-072). Not the 1.2 m of the floor-plan command: Samuel asked for 1 m. The cut is the
 * ordinary Section tool (axis down), so the user can move or remove it as any other cut.
 */

import { worldToPercent, worldToPosition, type AxisRange } from '@/lib/section/section-distance';

/** Height of the drawing cut above the storey floor, in metres. */
export const DRAWING_CUT_HEIGHT_M = 1;

/**
 * The Section tool `position` (percent of the cut range along viewer Y) for a cut 1 m above `floor`.
 * Like `storeyCutPosition`: inside the model's range the bar's own conversion, outside it the plain percentage
 * (a cut above the model top stays above it, #8162).
 */
export function drawingCutPosition(floor: number, range: AxisRange): number {
  const cut = floor + DRAWING_CUT_HEIGHT_M;
  const inRange = floor >= range.min - 1e-3 && floor <= range.max + 1e-3;
  const position = inRange ? worldToPosition(cut, range) : worldToPercent(cut, range);
  return Number.isFinite(position) ? position : 50;
}

/** The storey a placed plan drawing is calibrated to, or null (a section drawing or an unknown storey). */
export function calibratedStorey<T extends { guid: string }>(
  placement: { storeyGuid?: string; plane?: unknown } | null | undefined,
  options: readonly T[],
): T | null {
  if (!placement || placement.plane || !placement.storeyGuid) return null;
  return options.find((o) => o.guid === placement.storeyGuid) ?? null;
}
