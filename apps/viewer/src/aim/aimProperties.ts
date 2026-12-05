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
 */

import { setSupplementalPropertySource, supplementalTextProperty, type SupplementalPropertySet } from '@ifc-lite/parser';
import { SOURCE } from './bridge-core.js';

export const AIM_PROPERTIES_LOAD = 'AIM_PROPERTIES_LOAD' as const;
/** Upper bounds that keep a malformed push from building a huge index. */
const MAX_PROPERTIES = 32;
const MAX_ELEMENTS = 500_000;

export interface AimPropertiesWire {
  version: 1;
  /** Name of the property set, e.g. "AIM". */
  pset: string;
  properties: string[];
  elements: Record<string, Array<string | null>>;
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

/** Installs the pushed values as the page's supplied source; the newest push replaces the previous one. */
export function applyAimProperties(wire: AimPropertiesWire): number {
  const index = aimPropertyIndex(wire);
  setSupplementalPropertySource((guid) => index.get(guid));
  return index.size;
}

/** Bridge entry: true when the message was an AIM properties push (handled), false otherwise. */
export function handleAimProperties(data: unknown): boolean {
  if (!isAimPropertiesMessage(data)) return false;
  applyAimProperties(data.data);
  return true;
}
