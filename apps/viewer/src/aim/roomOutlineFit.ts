/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Laying the sides of a room on the lines of its drawing (AIM D-321 step 2): page points in and out, over `drawingFit.ts`. */

import type { PageBox, Pt } from './digitizePlan.js';
import { fitEdges, type InkRaster, type Px } from './drawingFit.js';
import { inward, moveCornerTo, type Ring } from './roomOutline.js';

/** How far side `i` moves into the room (minus = out of it) so that it lies on the face of a wall; null when none is near. */
export function fitSide(ink: InkRaster, box: PageBox, ring: Ring, i: number, reach: number): number | null {
  const scale = ink.width / (box[2] - box[0]);
  const px = (p: Pt): Px => [(p[0] - box[0]) * scale, (box[3] - p[1]) * scale];
  const n = inward(ring, i);
  // the page counts up, the picture down; the wall's ink ends where the room begins
  const out: Px = [n[0], -n[1]];
  const by = fitEdges(ink, [{ a: px(ring[i]), b: px(ring[(i + 1) % ring.length]), out }], out, reach * scale);
  return by === null ? null : by / scale;
}

/** Where corner `i` goes so that both its sides lie on walls; each side alone when only one does. */
export function fitCorner(ink: InkRaster, box: PageBox, ring: Ring, i: number, reach: number): Pt {
  const sides = [(i - 1 + ring.length) % ring.length, i];
  let to = ring[i];
  for (const side of sides) {
    const now = moveCornerTo(ring, i, to);
    const by = fitSide(ink, box, now, side, reach);
    if (by === null) continue;
    const n = inward(now, side);
    to = [to[0] + n[0] * by, to[1] + n[1] * by];
  }
  return to;
}
