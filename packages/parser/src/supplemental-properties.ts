/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM-FORK (AIM D-249): property sets that a host supplies for elements by
 * GlobalId, read beside the sets of the file. The AIM host sends values that
 * live in its database (the derived room of an element, the layer and its
 * ISO 19650 state) so the viewer's Search, Lists and Lens can filter on them
 * like on any property. They are read-only and never part of the change set:
 * they are not mutations, so nothing marks the model as edited or exports them.
 *
 * One source for the whole page: the GlobalId is unique across the federation.
 */

import { PropertyValueType } from '@ifc-lite/data';
import type { ExtractedProperty } from './property-value-parser.js';
import { readPropertySets } from './current-property-sets.js';

export interface SupplementalPropertySet {
  name: string;
  properties: ExtractedProperty[];
}

export type SupplementalPropertySource = (globalId: string) => readonly SupplementalPropertySet[] | null | undefined;

let source: SupplementalPropertySource | null = null;

/** Installs (or with null removes) the page-wide source of supplied sets. */
export function setSupplementalPropertySource(next: SupplementalPropertySource | null): void {
  source = next;
}

/** A plain text property, the form the host values take. */
export function supplementalTextProperty(name: string, value: string): ExtractedProperty {
  return { name, type: PropertyValueType.Label, value };
}

interface GlobalIdLookup {
  entities?: { getGlobalId?(expressId: number): string };
}

/**
 * Appends the supplied sets of the entity to the sets read from the file. A set
 * the file already carries under the same name wins, so a host can never hide
 * or rewrite authored data. Without a source the input array is returned as is.
 */
export function withSupplementalPropertySets<T extends { name: string }>(
  store: GlobalIdLookup,
  entityId: number,
  sets: T[],
): T[] {
  if (!source) return sets;
  const globalId = store.entities?.getGlobalId?.(entityId);
  if (!globalId) return sets;
  const supplied = source(globalId);
  if (!supplied || supplied.length === 0) return sets;
  const taken = new Set(sets.map((set) => set.name));
  const extra = supplied
    .filter((set) => !taken.has(set.name))
    .map((set) => ({ name: set.name, globalId: '', properties: set.properties.map((prop) => ({ ...prop })) }));
  return [...sets, ...(extra as unknown as T[])];
}

/** `readPropertySets` with the supplied sets appended; columnar-parser.ts imports it under that name. */
export function readPropertySetsWithSupplied(...args: Parameters<typeof readPropertySets>): ReturnType<typeof readPropertySets> {
  const [store, entityId] = args;
  return withSupplementalPropertySets(store, entityId, readPropertySets(...args));
}
