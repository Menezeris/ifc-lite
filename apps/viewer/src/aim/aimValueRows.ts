/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-247: pset values of the selected element that do not come from the IFC file. `owner` = a dated row a person
 * entered in AIM (amber "AIM vrstva"), `live` = computed by AIM now by a named function (teal "živé", never stored).
 * Pure: groups the wire rows by pset (owner rows first, then live) for AimInspectorTabs; the host sends them read-only.
 */

export interface AimValueWire {
  pset: string;
  property: string;
  value: string | number | boolean | null;
  origin: 'owner' | 'live';
  /** Who and from when, or the function and its inputs (Slovak, from the host). */
  source: string;
  ref: string;
  validFrom?: string;
  note?: string;
}

export interface AimValueGroup {
  pset: string;
  rows: { label: string; value: string; origin: 'owner' | 'live'; title: string }[];
}

export function formatAimValue(value: AimValueWire['value']): string {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'boolean') return value ? 'áno' : 'nie';
  return String(value);
}

/** Valid rows grouped by pset in the order the host sent; unknown origins are dropped. */
export function aimValueGroups(values: readonly AimValueWire[] | undefined): AimValueGroup[] {
  const groups = new Map<string, AimValueGroup>();
  for (const v of values ?? []) {
    if (!v || (v.origin !== 'owner' && v.origin !== 'live') || !v.pset || !v.property) continue;
    const group = groups.get(v.pset) ?? { pset: v.pset, rows: [] };
    group.rows.push({
      label: v.property,
      value: formatAimValue(v.value),
      origin: v.origin,
      title: v.note ? `${v.source} (${v.note})` : v.source,
    });
    groups.set(v.pset, group);
  }
  return [...groups.values()];
}
