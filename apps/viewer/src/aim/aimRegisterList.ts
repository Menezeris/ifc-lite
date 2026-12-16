/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-291 point 15 (viewer plan, 16 Dec): the shown list as the AIM host's register reads it, for "Otvoriť v
 * Databáze". The rule groups go as they are (the register reads the same FilterGroup format and leaves out what it
 * cannot answer), the scope's entity types by class name, the property and quantity columns as `Pset.Property`.
 * Saved views live in the register, so the list is shared there, not here.
 */

import { IfcTypeEnumToString, type IfcTypeEnum } from '@ifc-lite/data';
import type { ListDefinition } from '@ifc-lite/lists';
import type { RegisterList } from './aimHostActions.js';

/** The register keeps at most 20 columns; a name of 120 characters. */
const MAX_COLUMNS = 20;
const NAME_MAX = 120;

export function registerListOf(def: ListDefinition): RegisterList {
  const classes = [...new Set(def.entityTypes.map((type) => IfcTypeEnumToString(type as IfcTypeEnum)).filter(Boolean))];
  const columns = def.columns
    .filter((column) => (column.source === 'property' || column.source === 'quantity') && column.psetName && column.propertyName)
    .slice(0, MAX_COLUMNS)
    .map((column) => ({ pset: column.psetName as string, name: column.propertyName as string }));
  return { name: def.name.slice(0, NAME_MAX), classes, groups: def.groups ?? [], columns };
}
