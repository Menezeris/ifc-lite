/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-249: values from the AIM database as a read-only property set on the
 * elements, so Search, Lists and Lens filter on them like on file data. The
 * host sends AIM_PROPERTIES_LOAD after MODELS_LOADED; the set is read beside
 * the file sets through the parser's supplied-source hook, it is never a
 * mutation (nothing to save, nothing exported).
 *
 * Compact wire: one list of property names and per GlobalId one row of
 * values in that order; null = no value for that element.
 *
 * The set is for filters, lists and colours. The properties panel leaves it out
 * (AIM D-381): storey, room and model are already in the file. Only what `shown`
 * names (a code somebody gave, a room the file does not have) stands at the
 * element, on the card of the platform (AimPsetCards.tsx).
 */

import { setSupplementalPropertySource, supplementalTextProperty, type SupplementalPropertySet } from '@ifc-lite/parser';
import { create } from 'zustand';
import { SOURCE } from './bridge-core.js';

export const AIM_PROPERTIES_LOAD = 'AIM_PROPERTIES_LOAD' as const;
/** Upper bounds that keep a malformed push from building a huge index. */
const MAX_PROPERTIES = 32;
const MAX_ELEMENTS = 500_000;

export interface AimPropertiesWire {
  version: 1;
  /** Name of the property set, e.g. "Tect_Platform". */
  pset: string;
  properties: string[];
  elements: Record<string, Array<string | null>>;
  /** GlobalId -> names of the properties shown at the element itself; absent from an older host. */
  shown?: Record<string, string[]>;
}

export interface AimPropertiesMessage {
  source: typeof SOURCE;
  type: typeof AIM_PROPERTIES_LOAD;
  data: AimPropertiesWire;
}

function isRow(v: unknown, width: number): v is Array<string | null> {
  return Array.isArray(v) && v.length === width && v.every((cell) => cell === null || typeof cell === 'string');
}

/** All-or-nothing like the other host pushes: one bad row rejects the message. */
export function isAimPropertiesWire(v: unknown): v is AimPropertiesWire {
  if (!v || typeof v !== 'object') return false;
  const w = v as Partial<AimPropertiesWire>;
  if (w.version !== 1 || typeof w.pset !== 'string' || w.pset.length === 0) return false;
  const names = w.properties;
  if (!Array.isArray(names) || names.length === 0 || names.length > MAX_PROPERTIES) return false;
  if (!names.every((name) => typeof name === 'string' && name.length > 0)) return false;
  if (!w.elements || typeof w.elements !== 'object' || Array.isArray(w.elements)) return false;
  if (w.shown !== undefined && !(w.shown && typeof w.shown === 'object' && Object.values(w.shown).every((names) => Array.isArray(names)))) return false;
  const rows = Object.values(w.elements);
  return rows.length <= MAX_ELEMENTS && rows.every((row) => isRow(row, names.length));
}

export function isAimPropertiesMessage(data: unknown): data is AimPropertiesMessage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as { source?: unknown; type?: unknown; data?: unknown };
  return msg.source === SOURCE && msg.type === AIM_PROPERTIES_LOAD && isAimPropertiesWire(msg.data);
}

/** GlobalId -> the one supplied set of that element (only the properties that have a value). */
export function aimPropertyIndex(wire: AimPropertiesWire): Map<string, SupplementalPropertySet[]> {
  const index = new Map<string, SupplementalPropertySet[]>();
  for (const [guid, row] of Object.entries(wire.elements)) {
    const properties = row.flatMap((value, i) => (value === null ? [] : [supplementalTextProperty(wire.properties[i], value)]));
    if (properties.length > 0) index.set(guid, [{ name: wire.pset, properties }]);
  }
  return index;
}

/** The pushed values as the panel reads them. */
export const useAimProperties = create<{ wire: AimPropertiesWire | null }>(() => ({ wire: null }));

/** What the element itself shows of the pushed values, in the order of the wire. */
export function platformValuesOf(wire: AimPropertiesWire | null, guid: string | undefined): { name: string; value: string }[] {
  const names = guid ? wire?.shown?.[guid] : undefined;
  const row = guid ? wire?.elements[guid] : undefined;
  if (!wire || !names || !row) return [];
  return wire.properties.flatMap((name, i) => {
    const value = row[i];
    return names.includes(name) && value !== null ? [{ name, value }] : [];
  });
}

/** The sets of the file: the supplied one is for filters, not a property set of the element. */
export function withoutPlatformSet<T extends { name: string }>(sets: T[]): T[] {
  const name = useAimProperties.getState().wire?.pset;
  return name && sets.some((set) => set.name === name) ? sets.filter((set) => set.name !== name) : sets;
}

/** The GlobalIds an element no longer has. */
export function earlierGuids<T extends { active: boolean }>(history: readonly T[] | undefined): T[] {
  return (history ?? []).filter((entry) => !entry.active);
}

/** Installs the pushed values as the page's supplied source; the newest push replaces the previous one. */
export function applyAimProperties(wire: AimPropertiesWire): number {
  const index = aimPropertyIndex(wire);
  setSupplementalPropertySource((guid) => index.get(guid));
  useAimProperties.setState({ wire });
  return index.size;
}

/** Bridge entry: true when the message was an AIM properties push (handled), false otherwise. */
export function handleAimProperties(data: unknown): boolean {
  if (!isAimPropertiesMessage(data)) return false;
  applyAimProperties(data.data);
  return true;
}
