/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The outline of a room as a ring of corners in page points (AIM D-321 step 2): what a person does with it. Pure. */

import type { Pt } from './digitizePlan.js';

export type Ring = readonly Pt[];

export const MAX_CORNERS = 256;
/** Two sides closer to one direction than this are one straight line for a side that is dragged. */
const PARALLEL_SIN = 0.2;
const SAME_PT = 0.02;

const round2 = (v: number) => Math.round(v * 100) / 100;
const rounded = (p: Pt): Pt => [round2(p[0]), round2(p[1])];
const at = (ring: Ring, i: number): Pt => ring[(i + ring.length) % ring.length];
const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const minus = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];

const signedArea = (ring: Ring): number => ring.reduce((sum, p, i) => sum + cross(p, at(ring, i + 1)), 0) / 2;

/** In square points of the page. */
export const ringArea = (ring: Ring): number => Math.abs(signedArea(ring));

/** The unit vector across side `i` (corner i to i + 1) that points into the room. */
export function inward(ring: Ring, i: number): Pt {
  const [dx, dy] = minus(at(ring, i + 1), at(ring, i));
  const len = Math.hypot(dx, dy) || 1;
  const turn = signedArea(ring) >= 0 ? 1 : -1;
  return [(-dy / len) * turn, (dx / len) * turn];
}

export const sideMiddle = (ring: Ring, i: number): Pt => {
  const [a, b] = [at(ring, i), at(ring, i + 1)];
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
};

export const moveCornerTo = (ring: Ring, i: number, to: Pt): Pt[] => ring.map((p, k) => (k === i ? rounded(to) : p));

/** Corner `i` put level with its neighbours where it is within `reach` of them, so that walls stay square. */
export function squared(ring: Ring, i: number, to: Pt, reach: number): Pt {
  const level = (axis: 0 | 1) => {
    const near = [at(ring, i - 1), at(ring, i + 1)].map((p) => p[axis]).filter((v) => Math.abs(v - to[axis]) <= reach);
    return near.sort((a, b) => Math.abs(a - to[axis]) - Math.abs(b - to[axis]))[0] ?? to[axis];
  };
  return [level(0), level(1)];
}

/**
 * Side `i` moved by `by` along `inward`. Its neighbours grow or shrink in their own direction; one that runs on straight
 * from the side stays where it is and a step joins them, so a niche is two new corners and a drag.
 */
export function moveSide(ring: Ring, i: number, by: number): Pt[] {
  if (by === 0) return [...ring];
  const n = inward(ring, i);
  const [a, b] = [at(ring, i), at(ring, i + 1)];
  const along = minus(b, a);
  const len = Math.hypot(along[0], along[1]) || 1;
  const shifted = (p: Pt): Pt => [p[0] + n[0] * by, p[1] + n[1] * by];
  const end = (corner: Pt, beyond: Pt): Pt[] => {
    const side = minus(beyond, corner);
    const size = Math.hypot(side[0], side[1]);
    const sin = size > 0 ? cross(along, side) / (len * size) : 0;
    if (Math.abs(sin) < PARALLEL_SIN) return [corner, shifted(corner)];
    const k = cross(along, minus(shifted(corner), corner)) / cross(along, side);
    return [[corner[0] + side[0] * k, corner[1] + side[1] * k]];
  };
  const next = (i + 1) % ring.length;
  return ring.flatMap((p, k) => {
    if (k === i) return end(p, at(ring, i - 1)).map(rounded);
    if (k === next) return end(p, at(ring, i + 2)).reverse().map(rounded);
    return [p];
  });
}

/** A new corner on side `i` at the place nearest to `p`; null at the most corners a room can have. */
export function addCorner(ring: Ring, i: number, p: Pt): Pt[] | null {
  if (ring.length >= MAX_CORNERS) return null;
  const [a, b] = [at(ring, i), at(ring, i + 1)];
  const side = minus(b, a);
  const k = Math.min(1, Math.max(0, ((p[0] - a[0]) * side[0] + (p[1] - a[1]) * side[1]) / (side[0] ** 2 + side[1] ** 2 || 1)));
  return [...ring.slice(0, i + 1), rounded([a[0] + side[0] * k, a[1] + side[1] * k]), ...ring.slice(i + 1)];
}

/** Null for a triangle: a room has at least three corners. */
export const removeCorner = (ring: Ring, i: number): Pt[] | null => (ring.length <= 3 ? null : ring.filter((_, k) => k !== i));

/** Without corners that lie on each other. */
export function tidy(ring: Ring): Pt[] {
  const out = ring.filter((p, i) => Math.hypot(...minus(p, at(ring, i - 1))) > SAME_PT);
  return out.length >= 3 ? out : [...ring];
}

export const sameRing = (a: Ring, b: Ring): boolean =>
  a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i][0]) <= SAME_PT && Math.abs(p[1] - b[i][1]) <= SAME_PT);

/** Whether two sides cross: such a ring is no room. */
export function crossesItself(ring: Ring): boolean {
  const side = (p: Pt, q: Pt, r: Pt) => Math.sign(cross(minus(q, p), minus(r, p)));
  return ring.some((a, i) => {
    const b = at(ring, i + 1);
    return ring.some((c, k) => {
      const apart = Math.abs(i - k);
      if (k <= i || apart < 2 || apart === ring.length - 1) return false;
      const d = at(ring, k + 1);
      return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
    });
  });
}
