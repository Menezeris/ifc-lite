/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Walls of a floor plan corrected over the model (AIM D-303 step 3): pure geometry of the draft, no store. The walls
 * come from AIM as axes in metres of the plan (IFC XY of the storey); the draft keeps every one with its place in that
 * list, and `changesOf` says what AIM has to add, move or remove. Corners stay together: an end dragged away takes the
 * ends of the walls that meet in it.
 */

export type P2 = readonly [number, number];

/** One wall as AIM sends it (`GET .../sheets/{id}/walls`). */
export interface PlanWall {
  i: number;
  a: P2;
  b: P2;
  t: number;
  /** A boundary between two rooms where no wall stands. */
  line?: boolean;
}

export interface DraftWall {
  key: string;
  /** Place in the list AIM sent; null = drawn here. */
  i: number | null;
  a: P2;
  b: P2;
  t: number;
  line: boolean;
}

export interface WallDraft {
  /** The walls as they came, to tell what changed. */
  from: readonly DraftWall[];
  walls: readonly DraftWall[];
  /** Number for the next drawn wall. */
  next: number;
}

export type WallChange =
  | { op: 'add'; a: P2; b: P2; t?: number; line?: true }
  | { op: 'move'; i: number; a: P2; b: P2; t: number }
  | { op: 'remove'; i: number };

export type WallEnd = 'a' | 'b';

/** Ends closer than this meet in one corner (m). */
export const CORNER_M = 0.03;
/** AIM refuses a shorter wall (m). */
export const MIN_WALL_M = 0.05;
export const DEFAULT_WALL_M = 0.1;
export const MAX_WALL_M = 2;
/** AIM takes this many changes at once. */
export const MAX_CHANGES = 200;
const ROUND = 1000;
/** Walls within about 5 degrees run in the same direction. */
const PARALLEL_COS = 0.996;

const distance = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const dot = (p: P2, q: P2) => p[0] * q[0] + p[1] * q[1];
const rounded = (p: P2): P2 => [Math.round(p[0] * ROUND) / ROUND, Math.round(p[1] * ROUND) / ROUND];
const isPoint = (v: unknown): v is P2 => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** The walls of the answer; a malformed one is left out. */
export function parseWalls(raw: unknown): PlanWall[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((w: Partial<PlanWall> | null) =>
    w && Number.isInteger(w.i) && isPoint(w.a) && isPoint(w.b) && typeof w.t === 'number'
      ? [{ i: w.i as number, a: w.a, b: w.b, t: w.t, ...(w.line === true ? { line: true } : {}) }]
      : []);
}

export function draftOf(walls: readonly PlanWall[]): WallDraft {
  const from = walls.map((w) => ({ key: `w${w.i}`, i: w.i, a: w.a, b: w.b, t: w.t, line: w.line === true }));
  return { from, walls: from, next: 1 };
}

/** Moves one end of a wall, and with it the ends of the walls that meet there. */
export function moveCorner(draft: WallDraft, key: string, end: WallEnd, to: P2): WallDraft {
  const wall = draft.walls.find((w) => w.key === key);
  if (!wall) return draft;
  const at = wall[end];
  const moved = (p: P2) => (distance(p, at) <= CORNER_M ? to : p);
  return { ...draft, walls: draft.walls.map((w) => withEnds(w, w.key === key && end === 'a' ? to : moved(w.a), w.key === key && end === 'b' ? to : moved(w.b))) };
}

/**
 * Moves a wall square to its axis by `by` metres. The walls that end in it or at its ends follow; one that runs on in
 * the same direction stays, else it would go askew.
 */
export function slideWall(draft: WallDraft, key: string, by: number): WallDraft {
  const wall = draft.walls.find((w) => w.key === key);
  if (!wall) return draft;
  const n = normalOf(wall);
  const shifted = (p: P2): P2 => [p[0] + n[0] * by, p[1] + n[1] * by];
  const reach = wall.t / 2 + CORNER_M;
  const moved = (p: P2) => (distance(p, onAxis(p, wall)) <= reach ? shifted(p) : p);
  const parallel = (w: DraftWall) => Math.abs(dot(normalOf(w), n)) > PARALLEL_COS;
  return {
    ...draft,
    walls: draft.walls.map((w) => {
      if (w.key === key) return withEnds(w, shifted(w.a), shifted(w.b));
      return parallel(w) ? w : withEnds(w, moved(w.a), moved(w.b));
    }),
  };
}

/** Unit normal of the axis (left of a -> b). */
export function normalOf(w: { a: P2; b: P2 }): P2 {
  const len = distance(w.a, w.b) || 1;
  return [-(w.b[1] - w.a[1]) / len, (w.b[0] - w.a[0]) / len];
}

const withEnds = (w: DraftWall, a: P2, b: P2): DraftWall => (a === w.a && b === w.b ? w : { ...w, a, b });

/** Adds a wall, or a boundary line without a body; null when it is too short. */
export function addWall(draft: WallDraft, a: P2, b: P2, kind: { line: boolean; t: number }): WallDraft | null {
  if (distance(a, b) < MIN_WALL_M) return null;
  const wall: DraftWall = { key: `n${draft.next}`, i: null, a, b, t: kind.line ? 0 : kind.t, line: kind.line };
  return { ...draft, walls: [...draft.walls, wall], next: draft.next + 1 };
}

export function removeWall(draft: WallDraft, key: string): WallDraft {
  return { ...draft, walls: draft.walls.filter((w) => w.key !== key) };
}

export function setThickness(draft: WallDraft, key: string, t: number): WallDraft {
  if (!(t > 0) || t > MAX_WALL_M) return draft;
  return { ...draft, walls: draft.walls.map((w) => (w.key === key && !w.line ? { ...w, t } : w)) };
}

/** What AIM has to do so its list becomes the draft. */
export function changesOf(draft: WallDraft): WallChange[] {
  const now = new Map(draft.walls.map((w) => [w.key, w]));
  const out: WallChange[] = [];
  for (const was of draft.from) {
    const w = now.get(was.key);
    if (!w) out.push({ op: 'remove', i: was.i as number });
    else if (w !== was && (distance(w.a, was.a) > 1 / ROUND || distance(w.b, was.b) > 1 / ROUND || w.t !== was.t)) {
      out.push({ op: 'move', i: was.i as number, a: rounded(w.a), b: rounded(w.b), t: w.t });
    }
  }
  for (const w of draft.walls) {
    if (w.i !== null) continue;
    out.push({ op: 'add', a: rounded(w.a), b: rounded(w.b), ...(w.line ? { line: true as const } : { t: w.t }) });
  }
  // a boundary line has no thickness AIM would take
  return out.map((c) => (c.op === 'move' && !(c.t > 0) ? ({ op: 'move', i: c.i, a: c.a, b: c.b } as WallChange) : c));
}

/** A wall shorter than AIM takes came out of a drag: the draft cannot be saved with it. */
export const tooShort = (draft: WallDraft): boolean => draft.walls.some((w) => distance(w.a, w.b) < MIN_WALL_M);

/** The nearest point of the axis, kept between its ends. */
export function onAxis(p: P2, w: { a: P2; b: P2 }): P2 {
  const dx = w.b[0] - w.a[0];
  const dy = w.b[1] - w.a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return w.a;
  const s = Math.min(1, Math.max(0, ((p[0] - w.a[0]) * dx + (p[1] - w.a[1]) * dy) / len2));
  return [w.a[0] + s * dx, w.a[1] + s * dy];
}

/**
 * Where a point drawn or dragged by hand lands: on the end of a wall, else on its axis, both within `reach` metres.
 * `from` = the other end of the wall being drawn: without a wall near, the direction is kept square to the building
 * (`axes`, unit vectors) when it is nearly so.
 */
export function snap(p: P2, walls: readonly DraftWall[], reach: number, opts: { skip?: ReadonlySet<string>; from?: P2; axis?: P2 } = {}): P2 {
  const others = walls.filter((w) => !opts.skip?.has(w.key));
  const square = opts.from ? squared(p, opts.from, opts.axis ?? [1, 0], reach) : p;
  let best: P2 | null = null;
  let at = reach;
  for (const w of others) {
    for (const end of [w.a, w.b]) {
      const d = distance(p, end);
      if (d <= at) [best, at] = [end, d];
    }
  }
  if (best) return best;
  for (const w of others) {
    // the kept direction is followed to the wall it meets, so a square wall also ends square
    const hit = opts.from && square !== p ? crossing(opts.from, square, w) : null;
    const q = hit && distance(hit, p) <= reach ? hit : onAxis(p, w);
    const d = distance(p, q);
    if (d <= at) [best, at] = [q, d];
  }
  return best ?? square;
}

/** The point moved onto the direction of the building through `from`, when it is within `reach` of it. */
function squared(p: P2, from: P2, axis: P2, reach: number): P2 {
  const v: P2 = [p[0] - from[0], p[1] - from[1]];
  const along = v[0] * axis[0] + v[1] * axis[1];
  const across = -v[0] * axis[1] + v[1] * axis[0];
  if (Math.abs(across) <= reach) return [from[0] + along * axis[0], from[1] + along * axis[1]];
  if (Math.abs(along) <= reach) return [from[0] - across * axis[1], from[1] + across * axis[0]];
  return p;
}

/** Where the line `p`-`q` meets the axis of `w` between its ends, null when it does not. */
function crossing(p: P2, q: P2, w: { a: P2; b: P2 }): P2 | null {
  const [rx, ry] = [q[0] - p[0], q[1] - p[1]];
  const [sx, sy] = [w.b[0] - w.a[0], w.b[1] - w.a[1]];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const u = ((w.a[0] - p[0]) * ry - (w.a[1] - p[1]) * rx) / den;
  if (u < 0 || u > 1) return null;
  return [w.a[0] + u * sx, w.a[1] + u * sy];
}

/** The main direction of the plan: the one most wall length runs in (or square to it). */
export function mainAxis(walls: readonly { a: P2; b: P2 }[]): P2 {
  const byDegree = new Map<number, { length: number; angle: number }>();
  for (const w of walls) {
    const length = distance(w.a, w.b);
    if (length === 0) continue;
    const quarter = Math.PI / 2;
    const angle = ((Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) % quarter) + quarter) % quarter;
    const degree = Math.round((angle * 180) / Math.PI) % 90;
    const sum = byDegree.get(degree);
    if (sum) sum.length += length;
    else byDegree.set(degree, { length, angle });
  }
  const best = [...byDegree.values()].sort((x, y) => y.length - x.length)[0];
  return best ? [Math.cos(best.angle), Math.sin(best.angle)] : [1, 0];
}
