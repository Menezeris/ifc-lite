/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What a click on the floor plan hits (AIM D-477). A cut wall is an open shell seen from above: the pick of the 3D goes
 * through it and answers with the slab below. In 2D the cut surface under the pointer answers first, in both looks;
 * beside every cut the ordinary pick decides (floor, stair, sanitary ware under the cut).
 */

import type { Renderer } from '@ifc-lite/renderer';
import type { PlanPoint, PlanPolygon, PlanSheet } from './plan2dSheet.js';
import type { PlanToScreen } from './plan2dPick.js';
import { inFrame, isWallLike } from './plan2dOpenings.js';
import { cutLook, isShown, type PlanState } from './plan2dPaint.js';

type Shown = Pick<PlanState, 'hidden' | 'isolated'>;
/** A partition or a pane is a few pixels wide on screen: this near still counts, in CSS px. */
const NEAR_PX = 3;

const boxes = new WeakMap<PlanPolygon, [number, number, number, number]>();
function box(p: PlanPolygon): [number, number, number, number] {
  let b = boxes.get(p);
  if (!b) {
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { x, y } of p.rings[0] ?? []) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
    boxes.set(p, b);
  }
  return b;
}

function eachEdge(rings: readonly PlanPoint[][], visit: (a: PlanPoint, b: PlanPoint) => void): void {
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) visit(ring[j], ring[i]);
}

function inside(rings: readonly PlanPoint[][], at: PlanPoint): boolean {
  let odd = false;
  eachEdge(rings, (a, b) => {
    if ((a.y > at.y) !== (b.y > at.y) && at.x < ((b.x - a.x) * (at.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  });
  return odd;
}

function distance(rings: readonly PlanPoint[][], at: PlanPoint): number {
  let best = Infinity;
  eachEdge(rings, (a, b) => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = dx * dx + dy * dy;
    const t = long > 0 ? Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / long)) : 0;
    best = Math.min(best, Math.hypot(at.x - a.x - t * dx, at.y - a.y - t * dy));
  });
  return best;
}

/**
 * The element whose cut lies under `at` (plan metres), else the nearest within `near`; a cut slab only when nothing else
 * does. In the opening of a high window the wall is not drawn, so the click means the window.
 */
export function hitSheet(sheet: Pick<PlanSheet, 'polygons'> & Partial<Pick<PlanSheet, 'high'>>, at: PlanPoint, near: number, shown: Shown): number | null {
  let best: { id: number; type: string; gap: number; size: number } | null = null;
  for (const p of sheet.polygons) {
    const [x0, y0, x1, y1] = box(p);
    if (at.x < x0 - near || at.x > x1 + near || at.y < y0 - near || at.y > y1 + near || !isShown(p.id, shown)) continue;
    const gap = inside(p.rings, at) ? 0 : distance(p.rings, at);
    if (gap > near) continue;
    // Of two cuts over each other (a pane in its frame) the smaller one is meant.
    const size = (x1 - x0) * (y1 - y0) * (cutLook(p.type) === 'slab' ? 1e6 : 1);
    if (!best || gap < best.gap || (gap === best.gap && size < best.size)) best = { id: p.id, type: p.type, gap, size };
  }
  const over = best && isWallLike(best.type) ? sheet.high?.frames.find((f) => isShown(f.id, shown) && inFrame(f.ring, at)) : undefined;
  return over?.id ?? best?.id ?? null;
}

/** Shown elements whose cut has a corner in the screen rectangle or crosses it. */
export function sheetInRect(sheet: Pick<PlanSheet, 'polygons'>, m: PlanToScreen, rect: readonly [number, number, number, number], shown: Shown): number[] {
  const [x0, x1] = [Math.min(rect[0], rect[2]), Math.max(rect[0], rect[2])];
  const [y0, y1] = [Math.min(rect[1], rect[3]), Math.max(rect[1], rect[3])];
  const screen = (p: PlanPoint) => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
  const crosses = (a: PlanPoint, b: PlanPoint): boolean => {
    let [from, to] = [0, 1];
    for (const [p, d, low, high] of [[a.x, b.x - a.x, x0, x1], [a.y, b.y - a.y, y0, y1]]) {
      if (d === 0) { if (p < low || p > high) return false; continue; }
      const [s, e] = [(low - p) / d, (high - p) / d];
      from = Math.max(from, Math.min(s, e)); to = Math.min(to, Math.max(s, e));
    }
    return from <= to;
  };
  return sheet.polygons.filter((p) => {
    if (!isShown(p.id, shown)) return false;
    let hit = false;
    eachEdge(p.rings, (a, b) => { hit ||= crosses(screen(a), screen(b)); });
    return hit;
  }).map((p) => p.id);
}

/** What the picks need at the moment of a click; null = no plan on screen yet. */
export interface HitView { sheet: PlanSheet; toScreen: PlanToScreen; cutY: number }

/** Every pick of the viewer (click, touch, context menu, hover, rectangle) asks the plan first. Returns the way back. */
export function pickFromPlan(renderer: Renderer, view: () => HitView | null): () => void {
  const [pick, pickRect] = [renderer.pick, renderer.pickRect];
  const shownBy = (o: { hiddenIds?: ReadonlySet<number>; isolatedIds?: ReadonlySet<number> | null } | undefined): Shown =>
    ({ hidden: o?.hiddenIds ?? null, isolated: o?.isolatedIds ?? null });
  const planned: Renderer['pick'] = async (x, y, options) => {
    const v = view();
    if (v) {
      const [a, b, c, d, e, f] = v.toScreen;
      const det = a * d - b * c;
      const at = { x: (d * (x - e) - c * (y - f)) / det, y: (a * (y - f) - b * (x - e)) / det };
      const id = hitSheet(v.sheet, at, NEAR_PX / Math.sqrt(Math.abs(det)), shownBy(options));
      if (id !== null) return { expressId: id, worldXYZ: { x: at.x, y: v.cutY, z: at.y } };
    }
    return pick.call(renderer, x, y, options);
  };
  const plannedRect: Renderer['pickRect'] = async (x0, y0, x1, y1, options) => {
    const found = await pickRect.call(renderer, x0, y0, x1, y1, options);
    const v = view();
    if (v) for (const id of sheetInRect(v.sheet, v.toScreen, [x0, y0, x1, y1], shownBy(options))) found.add(id);
    return found;
  };
  renderer.pick = planned;
  renderer.pickRect = plannedRect;
  return () => {
    if (renderer.pick === planned) renderer.pick = pick;
    if (renderer.pickRect === plannedRect) renderer.pickRect = pickRect;
  };
}
