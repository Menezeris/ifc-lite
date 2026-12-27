/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The 360 photos of the ribbon's list by storey (AIM D-420). Without a store and React; AimPanoramasMenu.tsx shows it. */

import { storeyBelow } from './photoUnderlay.js';

export interface Panorama {
  id: string;
  name?: string;
  room?: string;
  takenAt?: string;
  aligned: boolean;
  world?: { x: number; y: number; z: number };
  anchorGuid?: string;
}

const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** The host's list, without what is not one; an older host sends none. */
export function readPanoramas(raw: unknown): Panorama[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((one: unknown) => {
    const p = one as Record<string, unknown> | null;
    const id = p && typeof p === 'object' ? text(p.id) : undefined;
    if (!p || !id) return [];
    const at = p.world as { x?: unknown; y?: unknown; z?: unknown } | undefined;
    const world = at && [at.x, at.y, at.z].every(Number.isFinite) ? (at as Panorama['world']) : undefined;
    return [{ id, name: text(p.name), room: text(p.room), takenAt: text(p.takenAt), aligned: p.aligned === true, world, anchorGuid: text(p.anchorGuid) }];
  });
}

export interface PanoramaGroup<S> {
  /** Null = the model with the photo's room is not open. */
  storey: S | null;
  items: Panorama[];
}

/** By storeys from the lowest one, photos of unknown height last. `heightOf` = the height of the photo or of its room's floor. */
export function panoramasByStorey<S extends { elevation: number }>(
  panoramas: readonly Panorama[],
  storeys: readonly S[],
  heightOf: (panorama: Panorama) => number | null,
): PanoramaGroup<S>[] {
  const groups = new Map<S | null, Panorama[]>();
  for (const one of panoramas) {
    const height = heightOf(one);
    const storey = height === null ? null : storeyBelow(storeys, height);
    groups.set(storey, [...(groups.get(storey) ?? []), one]);
  }
  return [...groups]
    .map(([storey, items]) => ({ storey, items }))
    .sort((a, b) => (a.storey?.elevation ?? Infinity) - (b.storey?.elevation ?? Infinity));
}
