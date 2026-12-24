/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Gestures of the wall editor laid on the lines of the drawing (AIM D-320): draft in, draft out; the lines are in `sheetFit.ts`. */

import type { PlanFit } from './sheetFit.js';
import { alongWall, moveOpening, openingEnds, shownOpenings, stretchOpening, type OpeningKind } from './wallOpenings.js';
import { CORNER_M, cornerEnds, moveCorner, normalOf, type P2, type WallDraft, type WallEnd } from './wallPlan.js';

/** Laid on the drawing this near to where it was, a thing is back in its place: no change of a few millimetres. */
export const BACK_M = 0.015;
export const moved = (p: P2, n: P2, by: number): P2 => [p[0] + n[0] * by, p[1] + n[1] * by];
export const apart = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** The corner put so that every wall that meets in it lies on the lines of the drawing. */
export function fitCorner(draft: WallDraft, key: string, end: WallEnd, to: P2, fit: PlanFit): P2 {
  const next = moveCorner(draft, key, end, to);
  let at = to;
  const done: P2[] = [];
  for (const k of [key, ...cornerEnds(draft, key, end).map((c) => c.key)]) {
    const wall = next.walls.find((w) => w.key === k);
    if (!wall || wall.line) continue;
    const n = normalOf(wall);
    if (done.some((d) => Math.abs(d[0] * n[0] + d[1] * n[1]) > 0.3)) continue;
    const by = fit.wall(wall);
    if (by === null) continue;
    at = moved(at, n, by);
    done.push(n);
  }
  return at;
}

/** A drawn wall laid on the lines; one that goes on from another in its direction keeps to that one. */
export function fitDrawn(draft: WallDraft, key: string, fit: PlanFit): WallDraft {
  const wall = draft.walls.find((w) => w.key === key);
  if (!wall || wall.line) return draft;
  const n = normalOf(wall);
  const goesOn = draft.walls.some((w) => w.key !== key && Math.abs(normalOf(w)[0] * n[0] + normalOf(w)[1] * n[1]) > 0.996
    && [w.a, w.b].some((p) => apart(p, wall.a) <= CORNER_M || apart(p, wall.b) <= CORNER_M));
  const by = goesOn ? null : fit.wall(wall);
  return by === null ? draft : { ...draft, walls: draft.walls.map((w) => (w === wall ? { ...w, a: moved(w.a, n, by), b: moved(w.b, n, by) } : w)) };
}

/** A dragged end takes only a line this near: a door has more of them beside its jamb (frame, leaf). */
export const END_FIT_M = 0.06;

/**
 * The moved opening on the drawing: in the middle between the lines found at both its ends, the width stays. The lines of a
 * door frame lie as far inside the opening at one end as at the other (OCB: 90 to 140 mm), so only the middle is sure.
 */
export function fitMiddle(draft: WallDraft, id: string, fit: PlanFit): WallDraft {
  const o = shownOpenings(draft).find((x) => x.id === id);
  const ends = o && openingEnds(o);
  if (!o?.host || !ends) return draft;
  const a = fit.jamb(o.host, ends.a, 'a');
  const b = fit.jamb(o.host, ends.b, 'b');
  if (a === null || b === null) return draft;
  const n = normalOf(o.host);
  return moveOpening(draft, id, moved(o.at, [n[1], -n[0]], (a + b) / 2));
}

/** A new opening: in the middle of the drawn one, and as wide, except a door, which keeps its width between the frames. */
export function fitAdded(draft: WallDraft, id: string, kind: OpeningKind, fit: PlanFit): WallDraft {
  const next = fitMiddle(draft, id, fit);
  return kind === 'door' ? next : fitEnd(fitEnd(next, id, 'a', fit), id, 'b', fit);
}

export function sameOpening(was: WallDraft, now: WallDraft, id: string): boolean {
  const [a, b] = [was, now].map((d) => shownOpenings(d).find((o) => o.id === id));
  return !!a?.host && !!b && a.wall === b.wall && Math.abs(alongWall(a.host, a.at) - alongWall(a.host, b.at)) < BACK_M && Math.abs(a.w - b.w) < BACK_M;
}

/** The dragged end of an opening on a jamb of the drawing. */
export function fitEnd(draft: WallDraft, id: string, end: 'a' | 'b', fit: PlanFit, most?: number): WallDraft {
  const o = shownOpenings(draft).find((x) => x.id === id);
  const at = o && openingEnds(o)?.[end];
  const by = o?.host && at ? fit.jamb(o.host, at, end, most) : null;
  if (!o?.host || !at || by === null) return draft;
  const n = normalOf(o.host);
  return stretchOpening(draft, id, end, moved(at, [n[1], -n[0]], by));
}
