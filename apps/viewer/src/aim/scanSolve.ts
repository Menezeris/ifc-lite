/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The placement of a LiDAR scan from two pairs of clicked points (AIM D-338). Pure; loaded with the alignment. */

import { alignTwoPoints, type TwoPointAlignRefusal } from '../lib/model-placement/two-point-align.js';
import { turn, upright, type Point3, type ScanPlacement, type ScanUpAxis } from './scanPlacement.js';

/** Above this the two pairs hardly show the same corners (a phone scan is accurate to centimetres). */
export const SCAN_ERROR_WARN_M = 0.1;

export type ScanSolution =
  | { ok: true; placement: ScanPlacement; /** Plan distance of the picked points in the scan and in the model. */ lengths: { scan: number; model: number } }
  | { ok: false; reason: TwoPointAlignRefusal };

/**
 * The placement from two pairs of points. The heading comes from the plan direction of the pairs; what is left over
 * (the scan is a little longer or shorter than the model) is split evenly between both pairs.
 */
export function solveScanPlacement(up: ScanUpAxis, scan: [Point3, Point3], model: [Point3, Point3]): ScanSolution {
  const [a, b] = scan.map((p) => upright(up, p));
  const fit = alignTwoPoints({ a, b, aPrime: model[0], bPrime: model[1] });
  if (!fit.ok) return fit;
  const { heading, check, movingPlanLength } = fit.alignment;
  const ta = turn(heading, a), tb = turn(heading, b);
  const translation = [0, 1, 2].map((i) => (model[0][i] + model[1][i] - ta[i] - tb[i]) / 2) as unknown as Point3;
  return {
    ok: true,
    placement: { v: 1, up, rotation: heading, translation, error: check.distance / 2, points: { scan, model } },
    lengths: { scan: movingPlanLength, model: movingPlanLength / check.planRatio },
  };
}
