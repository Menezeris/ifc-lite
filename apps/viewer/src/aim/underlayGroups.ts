/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Podklady výkresov zoskupené a filtrované podľa podlažia (AIM, doc "Podklady výkresov: ifc-lite vs AIM",
 * otázky 5 a 6 a doplnok 16. 12. 13:03; Samuel 18 Dec "rozbehni to, všetky", odporúčané predvoľby).
 *
 * Podlažie výkresu je podlažie jeho kalibrácie (`placement.storeyGuid`). Výkres rezu (`placement.plane`)
 * a výkres bez kalibrácie nemajú podlažie: idú do vlastných skupín, rovnako výkres, ktorého podlažie nie je
 * v načítaných modeloch (napr. model ešte nie je otvorený). Ten istý výpočet používa rozbaľovací zoznam
 * Podklady na karte AIM aj filter podlažia v paneli podkladov, preto je tu bez store a bez Reactu.
 */

/** Čo z výkresu treba: tvar `UnderlayDrawing` zo store. */
export interface UnderlayGroupInput {
  id: string;
  name: string;
  placement: { storeyGuid: string; plane?: unknown } | null;
}

/** Podlažie z načítaných modelov (tvar `StoreyOption` z `useFloorplanView`). */
export interface UnderlayStoreyRef {
  key: string;
  guid: string;
  name: string;
  elevation: number;
}

export type UnderlayGroupKind = 'storey' | 'other-storey' | 'sections' | 'unplaced';

export interface UnderlayGroup<T extends UnderlayGroupInput> {
  /** Kľúč skupiny: GUID podlažia, inak druh skupiny. */
  key: string;
  kind: UnderlayGroupKind;
  /** Len pri `storey`. */
  storey?: UnderlayStoreyRef;
  items: T[];
}

/** Hodnota filtra "všetky podlažia" v paneli (predvolená v AIM profile). */
export const UNDERLAY_FILTER_ALL = '*';
/** Hodnota filtra "bez podlažia": rezy, neumiestnené výkresy a výkresy podlažia mimo scény. */
export const UNDERLAY_FILTER_NONE = '-';

const byName = (a: UnderlayGroupInput, b: UnderlayGroupInput) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

/** Druh výkresu podľa kalibrácie a podlaží v scéne. */
export function underlayKind(d: UnderlayGroupInput, storeyGuids: ReadonlySet<string>): UnderlayGroupKind {
  if (!d.placement) return 'unplaced';
  if (d.placement.plane) return 'sections';
  return storeyGuids.has(d.placement.storeyGuid) ? 'storey' : 'other-storey';
}

/**
 * Výkresy po skupinách: podlažia od najvyššieho po najnižšie (ako v reze budovy), potom výkresy podlažia
 * mimo scény, rezy a neumiestnené. Prázdne skupiny sa vynechajú, vnútri skupiny podľa názvu.
 */
export function groupUnderlaysByStorey<T extends UnderlayGroupInput>(
  drawings: readonly T[],
  storeys: readonly UnderlayStoreyRef[],
): UnderlayGroup<T>[] {
  const storeyGuids = new Set(storeys.map((s) => s.guid));
  const byStorey = new Map<string, T[]>();
  const rest: Record<Exclude<UnderlayGroupKind, 'storey'>, T[]> = { 'other-storey': [], sections: [], unplaced: [] };
  for (const d of drawings) {
    const kind = underlayKind(d, storeyGuids);
    if (kind === 'storey') {
      const guid = d.placement!.storeyGuid;
      byStorey.set(guid, [...(byStorey.get(guid) ?? []), d]);
    } else {
      rest[kind].push(d);
    }
  }
  const groups: UnderlayGroup<T>[] = [];
  const seen = new Set<string>();
  for (const storey of [...storeys].sort((a, b) => b.elevation - a.elevation)) {
    const items = byStorey.get(storey.guid);
    // Federácia môže mať to isté podlažie (GUID) vo viacerých modeloch: jedna skupina.
    if (!items || seen.has(storey.guid)) continue;
    seen.add(storey.guid);
    groups.push({ key: storey.guid, kind: 'storey', storey, items: [...items].sort(byName) });
  }
  for (const kind of ['other-storey', 'sections', 'unplaced'] as const) {
    if (rest[kind].length > 0) groups.push({ key: kind, kind, items: [...rest[kind]].sort(byName) });
  }
  return groups;
}

/**
 * Filter zoznamu v paneli podkladov: `UNDERLAY_FILTER_ALL` = všetko, `UNDERLAY_FILTER_NONE` = výkresy bez
 * podlažia v scéne, inak kľúč podlažia (`StoreyOption.key`). Neznámy kľúč filtruje ako "všetko", aby
 * zoznam nikdy nezostal prázdny kvôli podlažiu, ktoré zmizlo zo scény. `keep` (napr. práve kalibrovaný
 * alebo vyžiadaný výkres) ostane v zozname vždy.
 */
export function filterUnderlays<T extends UnderlayGroupInput>(
  drawings: readonly T[],
  filter: string,
  storeys: readonly UnderlayStoreyRef[],
  keep: string | null = null,
): T[] {
  if (filter === UNDERLAY_FILTER_ALL) return [...drawings];
  const storeyGuids = new Set(storeys.map((s) => s.guid));
  if (filter === UNDERLAY_FILTER_NONE) {
    return drawings.filter((d) => d.id === keep || underlayKind(d, storeyGuids) !== 'storey');
  }
  const storey = storeys.find((s) => s.key === filter);
  if (!storey) return [...drawings];
  return drawings.filter((d) => d.id === keep || (d.placement?.storeyGuid === storey.guid && !d.placement.plane));
}
