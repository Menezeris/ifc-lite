/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * SELECT by position on the screen (AIM D-422): "click the outlet at the very bottom". Pure part: reading the wire
 * and choosing among the elements that are really seen; `selectAt.ts` reads them from the scene.
 */

export const SCREEN_PLACES = ['bottom', 'top', 'left', 'right', 'center'] as const;
export type ScreenPlace = (typeof SCREEN_PLACES)[number];

export interface SelectAt {
  place: ScreenPlace;
  /** IFC classes to choose from; empty = any. */
  types: string[];
  /** 1 = the outermost one, 2 = the second one... */
  nth: number;
}

export const MAX_NTH = 100;

export function parseSelectAt(raw: unknown): SelectAt | null {
  if (!raw || typeof raw !== 'object') return null;
  const { place, types = [], nth = 1 } = raw as { place?: unknown; types?: unknown; nth?: unknown };
  if (!(SCREEN_PLACES as readonly unknown[]).includes(place)) return null;
  if (!Array.isArray(types) || !types.every((t) => typeof t === 'string' && /^Ifc[A-Za-z0-9]+$/i.test(t))) return null;
  if (typeof nth !== 'number' || !Number.isInteger(nth) || nth < 1 || nth > MAX_NTH) return null;
  return { place: place as ScreenPlace, types, nth };
}

/** IfcWall also takes IfcWallStandardCase, which IFC4 files still carry. */
export function typeMatches(type: string, wanted: readonly string[]): boolean {
  if (wanted.length === 0) return true;
  const plain = (t: string) => t.toLowerCase().replace(/standardcase$/, '');
  return wanted.some((w) => plain(w) === plain(type));
}

export interface ScreenPoint {
  id: number;
  /** CSS pixels from the top left corner of the 3D view. */
  x: number;
  y: number;
}

/** Seen elements ordered from the asked edge (or the centre) of a view `width` x `height`. */
export function orderByPlace(points: readonly ScreenPoint[], place: ScreenPlace, width: number, height: number): ScreenPoint[] {
  const key: Record<ScreenPlace, (p: ScreenPoint) => number> = {
    bottom: (p) => -p.y,
    top: (p) => p.y,
    left: (p) => p.x,
    right: (p) => -p.x,
    center: (p) => Math.hypot(p.x - width / 2, p.y - height / 2),
  };
  const of = key[place];
  return [...points].sort((a, b) => of(a) - of(b) || a.id - b.id);
}

/** "IfcDuctSegment 12, IfcWall 3": what can be asked for instead. */
export function countTypes(types: readonly string[], max = 6): string {
  const counts = new Map<string, number>();
  for (const t of types) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, max).map(([t, n]) => `${t} ${n}`).join(', ');
}
