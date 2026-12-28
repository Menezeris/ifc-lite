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

const percent = (v: number) => +Math.min(100, Math.max(0, v)).toFixed(3);
const inPage = (page: Box, p: Px): RealityPoint => ({ x: percent(((p.x - page.left) / page.width) * 100), y: percent(((p.y - page.top) / page.height) * 100) });

function straight(a: Px, b: Px): Px {
  const angle = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) % 180;
  if (Math.min(angle, 180 - angle) <= SNAP_DEG) return { x: b.x, y: a.y };
  return Math.abs(angle - 90) <= SNAP_DEG ? { x: a.x, y: b.y } : b;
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
  if (kind === 'cross') {
    if (Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) < MIN_DRAG) return null;
    return [inPage(page, { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) }), inPage(page, { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) })];
  }
  return [inPage(page, a), inPage(page, kind === 'arrow' ? b : straight(a, b))];
}

export const isClosed = (points: readonly RealityPoint[]): boolean => {
  const [a, b] = [points[0], points.at(-1)];
  return points.length > 3 && !!a && !!b && a.x === b.x && a.y === b.y;
};

/** "2 100" -> 2100; null = empty, undefined = not a size in whole millimetres. */
export function sizeOf(typed: string): number | null | undefined {
  const text = typed.replace(/\s/gu, '').replace(/mm$/iu, '');
  if (!text) return null;
  const mm = /^\d{1,7}$/u.test(text) ? Number(text) : 0;
  return mm >= 1 && mm <= MAX_SIZE_MM ? mm : undefined;
}

/** What a mark needs before it says something: an arrow its text, a dimension its size. */
export function missing(d: Pick<RealityDraft, 'kind' | 'text' | 'size'>): 'needText' | 'needSize' | null {
  const size = sizeOf(d.size);
  if (size === undefined || (d.kind === 'dim' && size === null)) return 'needSize';
  return d.kind === 'arrow' && !d.text.trim() ? 'needText' : null;
}
