/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Drafts of shapes the AI proposes over the model (AIM D-480): the message of the host and the maths of moving and
 * turning. A part is an upright prism in the coordinates of the model (metres, Z up), so moving it changes only its
 * point and its turn. No store and no rendering here.
 */

import { ifcToViewerAxes, viewerToIfcAxes } from '@/lib/geo/coordinate-frame';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type World = { x: number; y: number; z: number };

export interface DraftPart {
  id: string;
  name: string;
  /** Corners around `at` before the turn. */
  outline: Vec2[];
  height: number;
  /** The point on the bottom the part is moved by. */
  at: Vec3;
  /** Degrees counter-clockwise from above. */
  turn: number;
  can_turn: boolean;
  /** Marks an element that goes away; it stays where it is. */
  removes?: boolean;
  /** A piece of a network (AIM D-513): it stands where its description says. */
  fixed?: boolean;
}

export type DraftStatus = 'proposed' | 'returned' | 'approved' | 'building' | 'done' | 'failed' | 'cancelled';

export interface ModelDraft {
  id: string;
  model: string;
  name: string;
  note: string | null;
  status: DraftStatus;
  version: number;
  parts: DraftPart[];
  comment: string | null;
  error: string | null;
  confirm_url: string | null;
  created: string[];
  live: boolean;
  by: string;
  builds: boolean;
  can_decide: boolean;
}

export interface ModelDraftsMessage {
  drafts: ModelDraft[];
  /** The last decision did not go through. */
  problem?: { draftId: string; code: string };
}

const isPart = (p: unknown): p is DraftPart => {
  const part = p as Partial<DraftPart> | null;
  return !!part && typeof part.id === 'string' && Array.isArray(part.outline) && part.outline.length >= 3
    && Array.isArray(part.at) && part.at.length === 3 && part.at.every(Number.isFinite) && Number.isFinite(part.height) && Number.isFinite(part.turn);
};
const isDraft = (d: unknown): d is ModelDraft => {
  const draft = d as Partial<ModelDraft> | null;
  return !!draft && typeof draft.id === 'string' && typeof draft.version === 'number' && Array.isArray(draft.parts) && draft.parts.length > 0 && draft.parts.every(isPart);
};

export function readModelDrafts(raw: unknown): ModelDraftsMessage | null {
  const m = raw as { drafts?: unknown; problem?: ModelDraftsMessage['problem'] } | null;
  if (!m || !Array.isArray(m.drafts)) return null;
  return { drafts: m.drafts.filter(isDraft), ...(m.problem && typeof m.problem.draftId === 'string' ? { problem: m.problem } : {}) };
}

/** A person still moves, returns or approves it. */
export const isOpen = (d: Pick<ModelDraft, 'status'>) => d.status === 'proposed' || d.status === 'returned' || d.status === 'failed';
/** Closed for the server too: only an approved one that waits for the AI can still be cancelled. */
export const canCancel = (d: Pick<ModelDraft, 'status'>) => isOpen(d) || d.status === 'approved';

const mm = (v: number) => Math.round(v * 1000) / 1000;
export const normalTurn = (deg: number) => mm(((deg % 360) + 360) % 360) % 360;

function rotate([x, y]: readonly [number, number], deg: number): Vec2 {
  const r = (deg * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
}

/** The corners of a part in the plan of the model. */
export const ringOf = (part: DraftPart): Vec2[] => part.outline.map((p) => {
  const [x, y] = rotate(p, part.turn);
  return [x + part.at[0], y + part.at[1]];
});

/** A marker of a removal and a piece of a network stay where they are. */
export const stays = (p: Pick<DraftPart, 'removes' | 'fixed'>) => p.removes === true || p.fixed === true;

/** `ids` = the parts that move. */
export const carried = (parts: readonly DraftPart[], ids: ReadonlySet<string>, by: Vec3): DraftPart[] =>
  parts.map((p) => (ids.has(p.id) && !stays(p) ? { ...p, at: [mm(p.at[0] + by[0]), mm(p.at[1] + by[1]), mm(p.at[2] + by[2])] } : p));

/** Turned together around one point, so several parts keep their arrangement. */
export const turned = (parts: readonly DraftPart[], ids: ReadonlySet<string>, pivot: Vec2, deg: number): DraftPart[] =>
  parts.map((p) => {
    if (!ids.has(p.id) || stays(p)) return p;
    const [x, y] = rotate([p.at[0] - pivot[0], p.at[1] - pivot[1]], deg);
    return { ...p, at: [mm(pivot[0] + x), mm(pivot[1] + y), p.at[2]], turn: normalTurn(p.turn + deg) };
  });

/** What the handles hold: the middle of the plan, the lowest bottom, the highest top and how far it reaches. */
export function gripOf(parts: readonly DraftPart[]): { at: Vec3; top: number; reach: number } {
  const rings = parts.flatMap(ringOf);
  const [xs, ys] = [rings.map((p) => p[0]), rings.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const at: Vec3 = [(x0 + x1) / 2, (y0 + y1) / 2, Math.min(...parts.map((p) => p.at[2]))];
  return { at, top: Math.max(...parts.map((p) => p.at[2] + p.height)), reach: Math.max(...rings.map((p) => Math.hypot(p[0] - at[0], p[1] - at[1]))) };
}

/** Right angles hold the turn a little, a person mostly wants one. */
export function snapTurn(deg: number, step = 90, within = 4): number {
  const near = Math.round(deg / step) * step;
  return Math.abs(deg - near) <= within ? near : deg;
}

export const toWorld = ([x, y, z]: Vec3, offset: World): World => {
  const p = ifcToViewerAxes({ x, y, z });
  return { x: p.x - offset.x, y: p.y - offset.y, z: p.z - offset.z };
};
export const toModel = (p: World, offset: World): Vec3 => {
  const q = viewerToIfcAxes({ x: p.x + offset.x, y: p.y + offset.y, z: p.z + offset.z });
  return [q.x, q.y, q.z];
};

export const samePlaces = (a: readonly DraftPart[], b: readonly DraftPart[]): boolean =>
  a.length === b.length && a.every((p, i) => p.id === b[i].id && p.turn === b[i].turn && p.at.every((v, k) => v === b[i].at[k]));
