/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Metres of the plan <-> points of the PDF page (AIM D-321). AIM sends how the page lies in the plan with the walls:
 * `affine` [a, b, c, d, e, f] takes a page point (x, y up) to metres: X = a x + b y + c, Y = d x + e y + f.
 */

import type { P2 } from './wallPlan.js';

export type Affine = readonly [number, number, number, number, number, number];

export interface SheetPage {
  page: number;
  affine: Affine;
}

export function parseSheetPage(raw: unknown): SheetPage | null {
  const v = raw as { page?: unknown; affine?: unknown } | null | undefined;
  if (!v || !Number.isInteger(v.page) || !Array.isArray(v.affine) || v.affine.length !== 6) return null;
  if (!v.affine.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const affine = v.affine as unknown as Affine;
  return determinant(affine) === 0 ? null : { page: v.page as number, affine };
}

const determinant = ([a, b, , d, e]: Affine) => a * e - b * d;

export const toPlan = ([a, b, c, d, e, f]: Affine, p: P2): P2 => [a * p[0] + b * p[1] + c, d * p[0] + e * p[1] + f];

export function toPage(m: Affine, q: P2): P2 {
  const [a, b, c, d, e, f] = m;
  const det = determinant(m);
  const [x, y] = [q[0] - c, q[1] - f];
  return [(e * x - b * y) / det, (a * y - d * x) / det];
}

/** Metres in one point of the page. */
export const metresPerPoint = (m: Affine): number => Math.sqrt(Math.abs(determinant(m)));
