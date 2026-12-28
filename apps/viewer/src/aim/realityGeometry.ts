/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The layer Reality (AIM D-413): shapes from a drag of the pointer, in % of the page. Pure, without the DOM. */

import type { RealityDraft, RealityPoint, RealityTool } from './realityLayerStore.js';

export interface Box { left: number; top: number; width: number; height: number }
export interface Px { x: number; y: number }

/** A shorter drag (px) is a click and draws nothing. */
export const MIN_DRAG = 6;
/** The points the platform takes of one mark. */
export const MAX_POINTS = 400;
const MAX_SIZE_MM = 1_000_000;
/** A line drawn by hand this close (degrees) to the edge of the page is meant along it. */
const SNAP_DEG = 3;
/** The ends of a shape this close (px) close it. */
const CLOSE_PX = 14;
/** The least width of a cross made from a drag along a wall (px). */
const CROSS_PX = 16;
/** The tail of an arrow to a tapped place, in % of the page. */
const TAIL = 6;

/** Kinds given by two opposite corners of their box. */
export const isBox = (kind: RealityTool): boolean => kind === 'cross' || kind === 'rect' || kind === 'ellipse' || kind === 'cloud';
/** Kinds with a field for one length; the size of the others is in their words. */
export const hasSize = (kind: RealityTool): boolean => kind === 'line' || kind === 'free' || kind === 'dim';
/** Sides of a drawn ellipse closer than this are meant as a circle. */
const ROUND = 0.15;

const percent = (v: number) => +Math.min(100, Math.max(0, v)).toFixed(3);
const inPage = (page: Box, p: Px): RealityPoint => ({ x: percent(((p.x - page.left) / page.width) * 100), y: percent(((p.y - page.top) / page.height) * 100) });

function straight(a: Px, b: Px): Px {
  const angle = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) % 180;
  if (Math.min(angle, 180 - angle) <= SNAP_DEG) return { x: b.x, y: a.y };
  return Math.abs(angle - 90) <= SNAP_DEG ? { x: a.x, y: b.y } : b;
}

function round(a: Px, b: Px): Px {
  const [w, h] = [Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
  const side = (w + h) / 2;
  return Math.abs(w - h) > ROUND * side ? b : { x: a.x + Math.sign(b.x - a.x) * side, y: a.y + Math.sign(b.y - a.y) * side };
}

/** At most `max` of the points, evenly, with both ends. */
export function thinned<T>(points: readonly T[], max: number): T[] {
  if (points.length <= max) return [...points];
  return Array.from({ length: max }, (_, i) => points[Math.round((i * (points.length - 1)) / (max - 1))]!);
}

/** The points of a mark from the way of the pointer (px of the window); null = a click, not a drag. */
export function shapeFromPath(kind: RealityTool, page: Box, path: readonly Px[]): RealityPoint[] | null {
  const a = path[0];
  const b = path.at(-1);
  if (!a || !b || page.width <= 0 || page.height <= 0) return null;
  const reach = Math.max(...path.map((p) => Math.hypot(p.x - a.x, p.y - a.y)));
  if (reach < MIN_DRAG) return null;
  if (kind === 'free') {
    const closed = path.length > 3 && reach > 2 * CLOSE_PX && Math.hypot(b.x - a.x, b.y - a.y) < CLOSE_PX;
    const points = thinned(path, closed ? MAX_POINTS - 1 : MAX_POINTS).map((p) => inPage(page, p));
    return closed ? [...points, points[0]!] : points;
  }
  if (Math.hypot(b.x - a.x, b.y - a.y) < MIN_DRAG) return null;
  if (isBox(kind)) {
    if (Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) < MIN_DRAG) return null;
    const end = kind === 'ellipse' ? round(a, b) : b;
    return [inPage(page, { x: Math.min(a.x, end.x), y: Math.min(a.y, end.y) }), inPage(page, { x: Math.max(a.x, end.x), y: Math.max(a.y, end.y) })];
  }
  return [inPage(page, a), inPage(page, kind === 'arrow' ? b : straight(a, b))];
}

export const isClosed = (points: readonly RealityPoint[]): boolean => {
  const [a, b] = [points[0], points.at(-1)];
  return points.length > 3 && !!a && !!b && a.x === b.x && a.y === b.y;
};

/** The page and the way of the pointer as every kind of mark the words of a person may mean. A tap is a place: an arrow to it, or a cross over the element there. */
export function shapesFromPath(page: Box, path: readonly Px[], element: Box | null): Partial<Record<RealityTool, RealityPoint[]>> | null {
  const line = shapeFromPath('line', page, path);
  const [a, b] = [path[0], path.at(-1)];
  if (!a || !b || page.width <= 0 || page.height <= 0) return null;
  if (line) {
    // along a wall there is no box to cross out, so it gets the thickness a pen would give it
    const [x, y] = [CROSS_PX - Math.abs(b.x - a.x), CROSS_PX - Math.abs(b.y - a.y)].map((v) => Math.max(0, v) / 2) as [number, number];
    const box = [{ x: Math.min(a.x, b.x) - x, y: Math.min(a.y, b.y) - y }, { x: Math.max(a.x, b.x) + x, y: Math.max(a.y, b.y) + y }];
    const corners = box.map((p) => inPage(page, p));
    return { line, dim: line, arrow: [inPage(page, a), inPage(page, b)], cross: corners, rect: corners, ellipse: corners, cloud: corners };
  }
  const tip = inPage(page, a);
  const arrow = [{ x: percent(tip.x + (tip.x > 50 ? -TAIL : TAIL)), y: percent(tip.y + (tip.y > 50 ? -TAIL : TAIL)) }, tip];
  if (!element) return { arrow };
  const [x, y] = [element.left * 100, element.top * 100];
  return { arrow, cross: [{ x: percent(x), y: percent(y) }, { x: percent(x + element.width * 100), y: percent(y + element.height * 100) }] };
}

const UNIT = { mm: 1, cm: 10, m: 1000 } as const;

/**
 * A size as people write it, in millimetres: "2 100", "90 cm", "2,91", "1 m 20". Without a unit whole numbers are millimetres and decimals metres; the
 * panel shows what was understood. null = empty, undefined = not a size.
 */
export function sizeOf(typed: string): number | null | undefined {
  const text = typed.replace(/\s/gu, '').replace(/,/gu, '.').toLowerCase();
  if (!text) return null;
  const both = /^(\d{1,4})m(\d{1,2})(?:cm)?$/u.exec(text);
  const one = /^(\d{1,7}(\.\d{1,3})?)(mm|cm|m)?$/u.exec(text);
  if (!both && !one) return undefined;
  const mm = both ? Number(both[1]) * 1000 + Number(both[2]) * 10 : Number(one![1]) * UNIT[(one![3] as keyof typeof UNIT | undefined) ?? (one![2] ? 'm' : 'mm')];
  const whole = Math.round(mm);
  return whole >= 1 && whole <= MAX_SIZE_MM ? whole : undefined;
}

/** The dictated words in the fields of a mark: a size goes to its own field where the kind has one, otherwise it stays in the sentence. */
export function spokenInto(draft: RealityDraft): RealityDraft {
  if (!draft.said) return draft;
  const { spoken, before } = draft.said;
  const sized = spoken.size_mm !== null && hasSize(draft.kind);
  const words = sized ? spoken.rest : spoken.text;
  return { ...draft, text: joined(before.text, words), size: sized ? String(spoken.size_mm) : before.size };
}

export const needsText = (kind: RealityTool): boolean => kind === 'arrow' || kind === 'cloud';

export const joined = (before: string, words: string): string => [before.trim(), words].filter(Boolean).join(' ');

/** What a mark needs before it says something: an arrow and a cloud their text, a dimension its size. */
export function missing(d: Pick<RealityDraft, 'kind' | 'text' | 'size'>): 'needText' | 'needSize' | null {
  const size = sizeOf(d.size);
  if (size === undefined || (d.kind === 'dim' && size === null)) return 'needSize';
  return needsText(d.kind) && !d.text.trim() ? 'needText' : null;
}
