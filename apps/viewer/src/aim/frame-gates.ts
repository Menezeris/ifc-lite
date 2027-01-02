/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Ktoré skryté triedy treba zapnúť, aby FOCUS / SELECT mal čo zarámovať
 * (AIM D-102). Čistá funkcia bez store - test ju beží bez načítania viewera.
 */

type Gate = { spaces: boolean; spatialZones: boolean; virtualElements: boolean };
type GateKey = keyof Gate;

/** Virtuálny prvok: prestupy pre rozvody (PROVISIONFORVOID, AIM D-303). */
const CLASS_GATE: Record<string, GateKey> = {
  IFCSPACE: 'spaces',
  IFCSPATIALZONE: 'spatialZones',
  IFCVIRTUALELEMENT: 'virtualElements',
};

/** Prepínače viditeľnosti, ktoré treba zapnúť, aby boli cieľové triedy v scéne. */
export function gatesToReveal(ifcTypes: readonly string[], gate: Gate): GateKey[] {
  const keys = new Set<GateKey>();
  for (const t of ifcTypes) {
    const key = CLASS_GATE[t.toUpperCase()];
    if (key && !gate[key]) keys.add(key);
  }
  return [...keys];
}


/**
 * The classes a group shown alone switches on (AIM D-497). A storey or a building holds its rooms next to its walls: their volumes would
 * cover what the group is shown for, so the rooms and zones stay off. One room with its elements, or a group mostly of rooms (a zone with its doors), shows them.
 */
const PLACES_SHARE = 0.25;

export function groupTypesToReveal(types: readonly string[]): string[] {
  const isPlace = (t: string) => ['IFCSPACE', 'IFCSPATIALZONE'].includes(t.toUpperCase());
  const places = types.filter(isPlace).length;
  return places > 1 && places < types.length * PLACES_SHARE ? types.filter((t) => !isPlace(t)) : [...types];
}
