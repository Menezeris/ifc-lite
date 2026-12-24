/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Walls of a floor plan corrected over the model (AIM D-303 step 3): pure geometry of the draft, no store. The walls
 * come from AIM as axes in metres of the plan (IFC XY of the storey); the draft keeps every one with its place in that
 * list, and `changesOf` says what AIM has to add, move or remove. Corners stay together: an end dragged away takes the
 * ends of the walls that meet in it.
 */

import { openingChanges, type DraftOpening, type OpeningChange } from './wallOpenings.js';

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
  /** Put in by a slide to close the step to a wall that stayed; gone again when the slide is taken back. */
  joint?: true;
}

export interface WallDraft {
  /** The walls as they came, to tell what changed. */
  from: readonly DraftWall[];
  walls: readonly DraftWall[];
  /** Number for the next drawn wall. */
  next: number;
  /** Samuel 23 Dec: rooms joined here, a point in each of the two (m); AIM keeps them with the walls. */
  joins?: readonly { a: P2; b: P2 }[];
  /** The joins AIM already keeps (j = its place there), shown dashed; `unjoined` are the ones taken back here. */
  saved?: readonly SavedJoin[];
  unjoined?: readonly number[];
  /** The openings in the walls (AIM D-320); where they stand now says `shownOpenings`. */
  openings?: readonly DraftOpening[];
}

/** A join AIM keeps: `j` is its place in AIM's list, the points in metres of the plan. */
export interface SavedJoin { j: number; a: P2; b: P2 }

export type WallChange =
  | { op: 'add'; a: P2; b: P2; t?: number; line?: true; joint?: true }
  | { op: 'move'; i: number; a: P2; b: P2; t: number }
  | { op: 'remove'; i: number }
  | { op: 'join'; a: P2; b: P2 }
  | { op: 'unjoin'; j: number }
  | OpeningChange;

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

export function draftOf(walls: readonly PlanWall[], saved: readonly SavedJoin[] = [], openings: readonly DraftOpening[] = []): WallDraft {
  const from = walls.map((w) => ({ key: `w${w.i}`, i: w.i, a: w.a, b: w.b, t: w.t, line: w.line === true }));
  return { from, walls: from, next: 1, ...(saved.length > 0 ? { saved } : {}), ...(openings.length > 0 ? { openings } : {}) };
}

/** The joins of AIM's answer (`joins` of the walls request); what is not well formed is left out. */
export function parseJoins(raw: unknown): SavedJoin[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x: Partial<SavedJoin> | null) =>
    x && Number.isInteger(x.j) && isPoint(x.a) && isPoint(x.b) ? [{ j: x.j as number, a: x.a, b: x.b }] : []);
}

/** The saved joins that still hold in the draft. */
export function keptJoins(draft: WallDraft): SavedJoin[] {
  const gone = new Set(draft.unjoined ?? []);
  return (draft.saved ?? []).filter((x) => !gone.has(x.j));
}

/** Takes back every saved join (Samuel 23 Dec: a wrong join must be undone); the rooms are computed again on save. */
export function unjoinAll(draft: WallDraft): WallDraft {
  const all = (draft.saved ?? []).map((x) => x.j);
  return all.length === 0 ? draft : { ...draft, unjoined: all };
}

/**
 * The ends that go with a dragged end, like a polyline (Samuel 23 Dec: "spojené a naťahuje sa ako guma"): the ends in
 * the same point, and the ends of walls in another direction that end within their bodies of it (a corner read from the
 * drawing, whose axes stop half a wall short of each other). A wall in the same direction is another wall beside it.
 */
export function cornerEnds(draft: WallDraft, key: string, end: WallEnd): { key: string; end: WallEnd; same: boolean }[] {
  const wall = draft.walls.find((w) => w.key === key);
  if (!wall) return [];
  const at = wall[end];
  const n = normalOf(wall);
  type End = { key: string; end: WallEnd; same: boolean };
  return draft.walls.flatMap((w) => (['a', 'b'] as const).flatMap((e): End[] => {
    if (w.key === key && e === end) return [];
    const gap = distance(w[e], at);
    if (gap <= CORNER_M) return [{ key: w.key, end: e, same: true }];
    if (w.key === key || parallelTo(w, n) || gap > (w.t + wall.t) / 2 + CORNER_M) return [];
    return [{ key: w.key, end: e, same: false }];
  }));
}

/** Moves one end of a wall, and with it the ends that meet there (`cornerEnds`): the same point, or kept beside it. */
export function moveCorner(draft: WallDraft, key: string, end: WallEnd, to: P2): WallDraft {
  const wall = draft.walls.find((w) => w.key === key);
  if (!wall) return draft;
  const at = wall[end];
  const by: P2 = [to[0] - at[0], to[1] - at[1]];
  const goes = new Map<string, boolean>(cornerEnds(draft, key, end).map((c) => [`${c.key}:${c.end}`, c.same]));
  goes.set(`${key}:${end}`, true);
  const moved = (w: DraftWall, e: WallEnd): P2 => {
    const same = goes.get(`${w.key}:${e}`);
    if (same === undefined) return w[e];
    return same ? to : [w[e][0] + by[0], w[e][1] + by[1]];
  };
  return { ...draft, walls: draft.walls.map((w) => withEnds(w, moved(w, 'a'), moved(w, 'b'))) };
}

/**
 * Moves a wall square to its axis by `by` metres. The walls that end in it follow with their end, and so does one it
 * ends on, when it would run past its end. A wall that runs on in the same direction stays, else it would go askew;
 * where that would leave a gap, a wall standing there keeps its length or a short new one closes it (`closeStep`), so
 * the rooms on both sides do not become one.
 */
export function slideWall(draft: WallDraft, key: string, by: number): WallDraft {
  const wall = draft.walls.find((w) => w.key === key);
  if (!wall) return draft;
  const n = normalOf(wall);
  const slid = withEnds(wall, shifted(wall.a, n, by), shifted(wall.b, n, by));
  const reach = wall.t / 2 + CORNER_M;
  const off = (p: P2) => distance(p, onAxis(p, wall));
  const follow = (w: DraftWall): DraftWall => {
    if (w.key === key) return slid;
    if (parallelTo(w, n)) return w;
    const [atA, atB] = [off(w.a), off(w.b)];
    if (Math.min(atA, atB) > reach) return w;
    // a wall shorter than the reach has both ends near: only the one that meets the wall goes with it
    return atA <= atB ? withEnds(w, shifted(w.a, n, by), w.b) : withEnds(w, w.a, shifted(w.b, n, by));
  };
  const walls = draft.walls.map(follow).filter((w) => !(w.joint && distance(w.a, w.b) <= Math.max(w.t / 2, MIN_WALL_M)));
  let next = draft.next;
  for (const end of ['a', 'b'] as const) {
    reachOut(draft.walls, walls, wall[end], slid[end], n);
    for (const on of draft.walls) {
      const from = on.key !== key && parallelTo(on, n) ? runsOnFrom(on, wall, end) : null;
      const step = from === null ? null : closeStep(draft.walls, walls, { wall, on, corner: wall[end], from, to: by, n });
      if (step) walls.push({ key: `n${next++}`, i: null, joint: true, ...step });
    }
  }
  return { ...draft, walls, next };
}

const shifted = (p: P2, n: P2, by: number): P2 => [p[0] + n[0] * by, p[1] + n[1] * by];
const parallelTo = (w: DraftWall, n: P2) => Math.abs(dot(normalOf(w), n)) > PARALLEL_COS;
/** Where a point lies from `origin` along the unit vector `n`. */
const along = (p: P2, origin: P2, n: P2) => dot([p[0] - origin[0], p[1] - origin[1]], n);

/** The walls square to the slid one that pass its corner, with the piece of the slide (`n` from the corner) they fill. */
function squareAt(walls: readonly DraftWall[], corner: P2, n: P2): { w: DraftWall; lo: number; hi: number }[] {
  const d: P2 = [n[1], -n[0]];
  return walls.flatMap((w) => {
    const beside = Math.max(Math.abs(along(w.a, corner, d)), Math.abs(along(w.b, corner, d)));
    if (Math.abs(dot(normalOf(w), d)) <= PARALLEL_COS || beside > w.t / 2 + CORNER_M) return [];
    const [p, q] = [along(w.a, corner, n), along(w.b, corner, n)];
    return [{ w, lo: Math.min(p, q), hi: Math.max(p, q) }];
  });
}

/** A wall the slid one ended on in the middle gets longer when the end now lies past it. Changes `walls`. */
function reachOut(before: readonly DraftWall[], walls: DraftWall[], corner: P2, now: P2, n: P2): void {
  const to = along(now, corner, n);
  const holds = (s: { lo: number; hi: number }, at: number) => s.lo - CORNER_M <= at && at <= s.hi + CORNER_M;
  if (squareAt(walls, corner, n).some((s) => holds(s, to))) return;
  const held = squareAt(before, corner, n).find((s) => holds(s, 0));
  const at = held ? walls.findIndex((w) => w.key === held.w.key) : -1;
  if (at < 0) return;
  const w = walls[at];
  const [p, q] = [along(w.a, corner, n), along(w.b, corner, n)];
  walls[at] = Math.abs(p - to) < Math.abs(q - to) ? withEnds(w, shifted(w.a, n, to - p), w.b) : withEnds(w, w.a, shifted(w.b, n, to - q));
}

/** How far beside the corner (along the normal of `wall`) a wall in its direction runs on from it, null when none does. */
function runsOnFrom(on: DraftWall, wall: DraftWall, end: WallEnd): number | null {
  const corner = wall[end];
  const [near, far] = distance(on.a, corner) <= distance(on.b, corner) ? [on.a, on.b] : [on.b, on.a];
  if (distance(near, corner) > Math.max(on.t, wall.t) / 2 + CORNER_M) return null;
  const inside = wall[end === 'a' ? 'b' : 'a'];
  const out: P2 = [corner[0] - inside[0], corner[1] - inside[1]];
  return along(far, corner, out) > 0 ? along(near, corner, normalOf(wall)) : null;
}

type Step = { wall: DraftWall; on: DraftWall; corner: P2; from: number; to: number; n: P2 };

/**
 * The step between a wall that stayed (`on`) and the slid one: nothing when their bodies still touch or a wall square to
 * them fills it; one that stood there and got shorter keeps its length (changes `walls`); else the short wall to add.
 */
function closeStep(before: readonly DraftWall[], walls: DraftWall[], s: Step): Pick<DraftWall, 'a' | 'b' | 't' | 'line'> | null {
  const line = s.wall.line || s.on.line;
  const touch = Math.min(s.wall.t, s.on.t) / 2;
  if (Math.abs(s.to - s.from) <= Math.max(touch, line ? 0 : MIN_WALL_M / 2)) return null;
  const fills = (w: { lo: number; hi: number }, slack: number) =>
    [[s.from, s.on.t / 2 + slack], [s.to, s.wall.t / 2 + CORNER_M]].every(([at, r]) => w.lo - r <= at && at <= w.hi + r);
  if (squareAt(walls, s.corner, s.n).some((w) => fills(w, 0))) return null;
  const stood = squareAt(before, s.corner, s.n).find((w) => fills(w, CORNER_M));
  const at = stood ? walls.findIndex((w) => w.key === stood.w.key) : -1;
  if (stood && at >= 0) {
    walls[at] = stood.w;
    return null;
  }
  return { a: shifted(s.corner, s.n, s.from), b: shifted(s.corner, s.n, s.to), t: line ? 0 : Math.min(s.wall.t, s.on.t), line };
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

/** Two neighbouring rooms become one, with or without a wall between them; null for one place twice. */
export function joinRooms(draft: WallDraft, a: P2, b: P2): WallDraft | null {
  if (distance(a, b) < MIN_WALL_M) return null;
  return { ...draft, joins: [...(draft.joins ?? []), { a, b }] };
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
    out.push({ op: 'add', a: rounded(w.a), b: rounded(w.b), ...(w.line ? { line: true as const } : { t: w.t }), ...(w.joint ? { joint: true as const } : {}) });
  }
  for (const j of draft.unjoined ?? []) out.push({ op: 'unjoin', j });
  for (const j of draft.joins ?? []) out.push({ op: 'join', a: rounded(j.a), b: rounded(j.b) });
  out.push(...openingChanges(draft));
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
