/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Fitting what is drawn over a drawing to its lines (AIM D-320): where an edge lies on a line of the drawing, ink is
 * just inside the edge and paper just outside it, for a line and for a filled wall alike. A wall is fitted by both its faces, a jamb of an opening by one edge. Pure pixels, no PDF.
 */

export type Px = readonly [number, number];

/** The drawing as ink: 0 = paper, 255 = black, row by row from the top. */
export interface InkRaster {
  ink: Uint8Array;
  width: number;
  height: number;
}

/** An edge and the side of it (unit vector) where the paper is. */
export interface Edge {
  a: Px;
  b: Px;
  out: Px;
}

const STEP_PX = 0.5;
/** Ink is looked for so far inside the edge and paper so far outside it (half a drawn line, and past a whole one). */
const INSIDE_PX = 0.75;
const OUTSIDE_PX = 2;
const MAX_SAMPLES = 160;
/** So much of the edge has to lie on a line. */
const MIN_SCORE = 0.4;
/** Places as good as the best one beside it lie on the same line. Two faces are put in the
 * middle of them, one edge as far out as it goes: that is where a filled wall ends. */
const SAME_LINE = 0.85;
/** A line further away has to be this much better than a near one. */
const FAR_PENALTY = 0.15;

function inkAt(r: InkRaster, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 + 1 >= r.width || y0 + 1 >= r.height) return 0;
  const [fx, fy] = [x - x0, y - y0];
  const i = y0 * r.width + x0;
  const top = r.ink[i] * (1 - fx) + r.ink[i + 1] * fx;
  const low = r.ink[i + r.width] * (1 - fx) + r.ink[i + r.width + 1] * fx;
  return (top * (1 - fy) + low * fy) / 255;
}

function score(r: InkRaster, e: Edge, dx: number, dy: number): number {
  const n = Math.min(MAX_SAMPLES, Math.max(6, Math.round(Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) / 2)));
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    // the very ends lie in the corners, where other lines meet
    const k = (i + 0.5) / n;
    const x = e.a[0] + (e.b[0] - e.a[0]) * k + dx;
    const y = e.a[1] + (e.b[1] - e.a[1]) * k + dy;
    sum += Math.max(0, inkAt(r, x - e.out[0] * INSIDE_PX, y - e.out[1] * INSIDE_PX) - inkAt(r, x + e.out[0] * OUTSIDE_PX, y + e.out[1] * OUTSIDE_PX));
  }
  return sum / n;
}

/** How far (px) along `dir` the edges move so that they lie on lines of the drawing; null when no line is within `reach`. */
export function fitEdges(r: InkRaster, edges: readonly Edge[], dir: Px, reach: number): number | null {
  if (edges.length === 0 || reach < STEP_PX) return null;
  const steps = Math.floor(reach / STEP_PX);
  const scores = Array.from({ length: 2 * steps + 1 }, (_, i) => {
    const by = (i - steps) * STEP_PX;
    return edges.reduce((sum, e) => sum + score(r, e, dir[0] * by, dir[1] * by), 0) / edges.length;
  });
  const worth = (i: number) => scores[i] - (FAR_PENALTY * Math.abs(i - steps)) / steps;
  let best = -1;
  scores.forEach((s, i) => {
    if (s >= MIN_SCORE && (best < 0 || worth(i) > worth(best))) best = i;
  });
  if (best < 0) return null;
  let [lo, hi] = [best, best];
  while (lo > 0 && scores[lo - 1] >= scores[best] * SAME_LINE) lo -= 1;
  while (hi < scores.length - 1 && scores[hi + 1] >= scores[best] * SAME_LINE) hi += 1;
  if (edges.length > 1) return ((lo + hi) / 2 - steps) * STEP_PX;
  const outward = edges[0].out[0] * dir[0] + edges[0].out[1] * dir[1] > 0;
  return ((outward ? hi : lo) - steps) * STEP_PX;
}
