/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Openings in the walls of a floor plan (AIM D-321): pure geometry of the draft. An opening keeps the wall it stands in, and
 * where it is follows from that wall as it is now (`shownOpenings`), by the same rule AIM uses when it saves
 * (lib/passport/sheet-openings.ts): beside its place on the axis, never past an end; without its wall it is gone.
 */

import { onAxis, type DraftWall, type P2, type WallDraft } from './wallPlan.js';

export const OPENING_KINDS = ['door', 'window', 'opening'] as const;
export type OpeningKind = (typeof OPENING_KINDS)[number];

export const LEAF_WAYS = ['swing', 'double', 'sliding'] as const;
export type LeafWay = (typeof LEAF_WAYS)[number];

/** How a door opens: the end of its wall the hinge is at (a sliding leaf goes that way), and the side from a to b it opens to. */
export interface Leaf {
  way: LeafWay;
  hinge: 'a' | 'b';
  side: 'left' | 'right';
}

/** The door or window in an opening (step 3 of D-321): height and sill in metres, the code of its type (DD02), its leaf. */
export interface Filling {
  h?: number;
  z?: number;
  tag?: string;
  leaf?: Leaf;
}
type Said = { [K in keyof Filling]?: Filling[K] | null };
export const FILLING_KEYS = ['h', 'z', 'tag', 'leaf'] as const;

interface Place { at: P2; w: number; kind: OpeningKind }

export interface DraftOpening extends Place {
  id: string;
  /** What AIM knows of its door or window, and which of it a person said there. */
  fill?: Filling;
  own?: readonly (keyof Filling)[];
  /** What was said here; null = back to the drawing. */
  said?: Said;
  /** Key of its wall; null = AIM found it in none. */
  wall: string | null;
  /** As it came from AIM; missing = drawn here. */
  from?: Place & { wall: string | null };
  gone?: true;
}

export type OpeningChange =
  | ({ op: 'opening_add'; at: P2; w: number; kind: OpeningKind } & Said)
  | ({ op: 'opening_move'; id: string; at: P2; w?: number; kind?: OpeningKind } & Said)
  | { op: 'opening_remove'; id: string };

/** AIM takes widths between these (m). */
export const MIN_OPENING_M = 0.2;
export const MAX_OPENING_M = 20;
export const OPENING_WIDTH_M: Record<OpeningKind, number> = { door: 0.9, window: 1.2, opening: 0.9 };
/** A point this far beside the body of a wall still belongs to it (AIM: REACH_M). */
const REACH_M = 0.25;
const SAME_M = 0.001;

const distance = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const mm = (v: number) => Math.round(v * 1000) / 1000;
export const wallLength = (w: { a: P2; b: P2 }) => distance(w.a, w.b);
const isPoint = (v: unknown): v is P2 => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

const parseLeaf = (raw: unknown): Leaf | undefined => {
  const { way, hinge, side } = (raw ?? {}) as Record<string, unknown>;
  const known = LEAF_WAYS.find((w) => w === way);
  return known && (hinge === 'a' || hinge === 'b') && (side === 'left' || side === 'right') ? { way: known, hinge, side } : undefined;
};

function parseFilling(o: Record<string, unknown>): Pick<DraftOpening, 'fill' | 'own'> {
  const leaf = parseLeaf(o.leaf);
  const fill: Filling = {
    ...(typeof o.h === 'number' ? { h: o.h } : {}), ...(typeof o.z === 'number' ? { z: o.z } : {}),
    ...(typeof o.tag === 'string' && o.tag ? { tag: o.tag } : {}), ...(leaf ? { leaf } : {}),
  };
  const own = Array.isArray(o.own) ? FILLING_KEYS.filter((k) => (o.own as unknown[]).includes(k)) : [];
  return { ...(Object.keys(fill).length > 0 ? { fill } : {}), ...(own.length > 0 ? { own } : {}) };
}

/** What is known of the door or window now: what was said here, else what AIM has. */
export function fillingOf(o: DraftOpening): Filling {
  const out: Filling = { ...o.fill };
  for (const key of FILLING_KEYS) {
    const said = o.said?.[key];
    if (said === null) delete out[key];
    else if (said !== undefined) Object.assign(out, { [key]: said });
  }
  return out;
}

/** The openings of AIM's answer; a malformed one is left out. */
export function parseOpenings(raw: unknown): DraftOpening[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((o: Record<string, unknown> | null): DraftOpening[] => {
    const kind = OPENING_KINDS.find((k) => k === o?.kind);
    if (!o || typeof o.id !== 'string' || !isPoint(o.at) || typeof o.w !== 'number' || !(o.w > 0) || !kind) return [];
    const from: Place = { at: o.at, w: o.w, kind };
    const wall = Number.isInteger(o.wall) ? `w${o.wall as number}` : null;
    return [{ id: o.id, wall, ...from, from: { ...from, wall }, ...parseFilling(o) }];
  });
}

/** Unit vector along the axis. */
export function axisOf(w: { a: P2; b: P2 }): P2 {
  const len = wallLength(w) || 1;
  return [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
}

/** How far from the start of the axis a point lies. */
export function alongWall(w: { a: P2; b: P2 }, p: P2): number {
  const u = axisOf(w);
  return (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1];
}

const pointAlong = (w: { a: P2; b: P2 }, s: number): P2 => {
  const u = axisOf(w);
  return [w.a[0] + u[0] * s, w.a[1] + u[1] * s];
};

/** The point on the axis beside `at`, so far from the ends that the opening stays inside. */
export function onWall(w: { a: P2; b: P2 }, at: P2, wide: number): P2 {
  const len = wallLength(w);
  return pointAlong(w, len <= wide ? len / 2 : Math.min(len - wide / 2, Math.max(wide / 2, alongWall(w, at))));
}

/** The wall that runs through a point, null when none does. */
export function hostWall(walls: readonly DraftWall[], at: P2, reach = REACH_M): DraftWall | null {
  let best: DraftWall | null = null;
  let near = Infinity;
  for (const w of walls) {
    if (w.line) continue;
    const off = distance(at, onAxis(at, w));
    if (off <= w.t / 2 + reach && off < near) [best, near] = [w, off];
  }
  return best;
}

const touched = (o: DraftOpening) => !o.from || distance(o.at, o.from.at) > SAME_M || o.w !== o.from.w || o.kind !== o.from.kind || o.said !== undefined;

export interface ShownOpening extends DraftOpening {
  host: DraftWall | null;
}

/** The openings where the walls of the draft have them now; one whose wall was taken away is not among them. */
export function shownOpenings(draft: WallDraft): ShownOpening[] {
  const walls = new Map(draft.walls.map((w) => [w.key, w]));
  const before = new Map(draft.from.map((w) => [w.key, w]));
  return (draft.openings ?? []).flatMap((o): ShownOpening[] => {
    if (o.gone) return [];
    if (o.wall === null) return [{ ...o, host: null }];
    const host = walls.get(o.wall) ?? hostWall(draft.walls, o.at);
    if (!host) return [];
    const still = !touched(o) && host === before.get(o.wall);
    return [{ ...o, wall: host.key, host, at: still ? o.at : onWall(host, o.at, o.w) }];
  });
}

const replaced = (draft: WallDraft, next: DraftOpening): WallDraft => ({ ...draft, openings: (draft.openings ?? []).map((o) => (o.id === next.id ? next : o)) });
const shown = (draft: WallDraft, id: string) => shownOpenings(draft).find((o) => o.id === id) ?? null;
const bare = ({ host: _host, ...o }: ShownOpening): DraftOpening => o;

/** A new opening in the wall under the point; null when there is no wall or it is too short. */
export function addOpening(draft: WallDraft, at: P2, kind: OpeningKind, w = OPENING_WIDTH_M[kind]): { draft: WallDraft; id: string } | null {
  const host = hostWall(draft.walls, at);
  if (!host || wallLength(host) < w) return null;
  const id = `o${draft.next}`;
  const opening: DraftOpening = { id, wall: host.key, at: onWall(host, at, w), w, kind };
  return { id, draft: { ...draft, openings: [...(draft.openings ?? []), opening], next: draft.next + 1 } };
}

/** Moves an opening along its wall, or into another one the point lies in. */
export function moveOpening(draft: WallDraft, id: string, to: P2): WallDraft {
  const o = shown(draft, id);
  if (!o) return draft;
  const beside = o.host ? distance(to, onAxis(to, o.host)) - o.host.t / 2 : Infinity;
  const other = beside > REACH_M ? hostWall(draft.walls, to, 0) : null;
  const wall = other && wallLength(other) >= o.w ? other : o.host;
  return wall ? replaced(draft, { ...bare(o), wall: wall.key, at: onWall(wall, to, o.w) }) : draft;
}

/** The two ends of an opening on the axis, in the direction of its wall. */
export function openingEnds(o: ShownOpening): { a: P2; b: P2 } | null {
  if (!o.host) return null;
  const s = alongWall(o.host, o.at);
  return { a: pointAlong(o.host, s - o.w / 2), b: pointAlong(o.host, s + o.w / 2) };
}

/** Drags one end of an opening; the other stays. */
export function stretchOpening(draft: WallDraft, id: string, end: 'a' | 'b', to: P2): WallDraft {
  const o = shown(draft, id);
  if (!o?.host) return draft;
  const s = alongWall(o.host, o.at);
  const wanted = alongWall(o.host, to);
  const len = wallLength(o.host);
  const [lo, hi] = end === 'a'
    ? [Math.max(0, Math.min(wanted, s + o.w / 2 - MIN_OPENING_M)), s + o.w / 2]
    : [s - o.w / 2, Math.min(len, Math.max(wanted, s - o.w / 2 + MIN_OPENING_M))];
  if (hi - lo < MIN_OPENING_M || hi - lo > MAX_OPENING_M) return draft;
  return replaced(draft, { ...bare(o), at: pointAlong(o.host, (lo + hi) / 2), w: hi - lo });
}

/** Width given as a number: the middle stays, unless the end of the wall is near. */
export function setOpeningWidth(draft: WallDraft, id: string, w: number): WallDraft {
  const o = shown(draft, id);
  if (!o?.host || !(w >= MIN_OPENING_M) || w > Math.min(MAX_OPENING_M, wallLength(o.host))) return draft;
  return replaced(draft, { ...bare(o), w, at: onWall(o.host, o.at, w) });
}

export function setOpeningKind(draft: WallDraft, id: string, kind: OpeningKind): WallDraft {
  const o = shown(draft, id);
  return o ? replaced(draft, { ...bare(o), kind }) : draft;
}

/** Says what the door or window is; null = as the drawing has it. What says the same as AIM is no change. */
export function setFilling(draft: WallDraft, id: string, change: Said): WallDraft {
  const o = shown(draft, id);
  if (!o) return draft;
  const said: Said = { ...o.said, ...change };
  for (const key of FILLING_KEYS) {
    const same = said[key] === null ? !o.own?.includes(key) : JSON.stringify(said[key]) === JSON.stringify(o.fill?.[key]);
    if (same) delete said[key];
  }
  const { said: _was, ...rest } = bare(o);
  return replaced(draft, Object.keys(said).length > 0 ? { ...rest, said } : rest);
}

/** The codes used in the drawing, to choose from. */
export function tagsOf(draft: WallDraft, kind: OpeningKind): string[] {
  return [...new Set(shownOpenings(draft).flatMap((o) => (o.kind === kind ? (fillingOf(o).tag ?? []) : [])))].sort();
}

export function removeOpening(draft: WallDraft, id: string): WallDraft {
  const o = (draft.openings ?? []).find((x) => x.id === id);
  if (!o) return draft;
  if (!o.from) return { ...draft, openings: (draft.openings ?? []).filter((x) => x !== o) };
  return replaced(draft, { ...o, gone: true });
}

/** What AIM has to do with the openings; one that only went along with its wall, AIM moves by itself. */
export function openingChanges(draft: WallDraft): OpeningChange[] {
  const now = new Map(shownOpenings(draft).map((o) => [o.id, o]));
  return (draft.openings ?? []).flatMap((o): OpeningChange[] => {
    const at = now.get(o.id);
    if (!o.from) return at ? [{ op: 'opening_add', at: [mm(at.at[0]), mm(at.at[1])], w: mm(at.w), kind: at.kind, ...at.said }] : [];
    if (o.gone || (!at && touched(o))) return [{ op: 'opening_remove', id: o.id }];
    if (!at || !touched(o)) return [];
    // the leaf is kept by the ends of its wall: in another wall it is said again
    const leaf = at.own?.includes('leaf') && at.wall !== o.from.wall ? { leaf: fillingOf(at).leaf } : {};
    return [{
      op: 'opening_move', id: o.id, at: [mm(at.at[0]), mm(at.at[1])],
      ...(at.w === o.from.w ? {} : { w: mm(at.w) }), ...(at.kind === o.from.kind ? {} : { kind: at.kind }), ...leaf, ...at.said,
    }];
  });
}

/** An opening a person set is wider than its wall is now: AIM would refuse it. */
export const tooWide = (draft: WallDraft): boolean => shownOpenings(draft).some((o) => o.host !== null && touched(o) && wallLength(o.host) + SAME_M < o.w);
