/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Laying walls and openings of the plan on the lines of its drawing (AIM D-320): metres in, metres out, over `drawingFit.ts`. */

import { toPercent, type PageBox } from './digitizePlan.js';
import { fitEdges, type Edge, type InkRaster, type Px } from './drawingFit.js';
import { metresPerPoint, toPage, type Affine } from './sheetPlan.js';
import { axisOf } from './wallOpenings.js';
import { normalOf, type P2 } from './wallPlan.js';

/** What lies on the lines of the drawing; null when no line is near. */
export interface PlanFit {
  /** How far along its normal the wall moves so that its faces lie on lines. */
  wall: (w: { a: P2; b: P2; t: number }) => number | null;
  /** How far along its wall one end of an opening moves so that it lies on a jamb; at most by `most` metres. */
  jamb: (host: { a: P2; b: P2; t: number }, at: P2, end: 'a' | 'b', most?: number) => number | null;
}

/** Fits on the ink of the page; lengths in metres, `reach` too. */
export function fitOn(ink: InkRaster, box: PageBox, affine: Affine, reach: number): PlanFit {
  const px = (p: P2): Px => {
    const at = toPercent(box, [...toPage(affine, p)]);
    return [(at.x / 100) * ink.width, (at.y / 100) * ink.height];
  };
  const pxPerM = ink.width / (box[2] - box[0]) / metresPerPoint(affine);
  /** A direction of the plan on the raster. */
  const dir = (at: P2, v: P2): Px => {
    const [p, q] = [px(at), px([at[0] + v[0], at[1] + v[1]])];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
  };
  const inverse = (d: Px): Px => [-d[0], -d[1]];
  const metres = (by: number | null) => (by === null ? null : by / pxPerM);
  const beside = (p: P2, n: P2, by: number): P2 => [p[0] + n[0] * by, p[1] + n[1] * by];
  return {
    wall: (w) => {
      const n = normalOf(w);
      const out = dir(w.a, n);
      const face = (side: 1 | -1): Edge => ({
        a: px(beside(w.a, n, (side * w.t) / 2)), b: px(beside(w.b, n, (side * w.t) / 2)), out: side === 1 ? out : inverse(out),
      });
      return metres(fitEdges(ink, [face(1), face(-1)], out, reach * pxPerM));
    },
    jamb: (host, at, end, most = reach) => {
      const n = normalOf(host);
      const u = dir(at, axisOf(host));
      const edge: Edge = { a: px(beside(at, n, host.t / 2)), b: px(beside(at, n, -host.t / 2)), out: end === 'a' ? u : inverse(u) };
      return metres(fitEdges(ink, [edge], u, Math.min(reach, most) * pxPerM));
    },
  };
}
