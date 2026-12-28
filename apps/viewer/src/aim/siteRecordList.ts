/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The records of the ribbon's list by storey and room (AIM D-448). Without a store and React; AimSiteRecordsList.tsx shows it. */

import { storeyBelow } from './photoUnderlay.js';

export type SiteRecordKind = 'photo' | 'pano360' | 'note';

export interface SiteRecord {
  id: string;
  kind: SiteRecordKind;
  personal: boolean;
  name?: string;
  room?: string;
  takenAt?: string;
  aligned: boolean;
  world?: { x: number; y: number; z: number };
  anchorGuid?: string;
  /** The floor of a room no loaded model draws, IFC metres. */
  level?: number;
  /** Photos of one place share it (AIM D-284, D-453); without it the photo stands alone. */
  place?: string;
  /** The direction of the photo, of a 360 photo its middle column: radians, 0 = IFC +Y, counter-clockwise. */
  yaw?: number;
  pitch?: number;
  /** What its details say (AIM D-455); an older host sends none. */
  author?: string;
  text?: string;
  element?: string;
  /** The host can open it beside the model. */
  beside: boolean;
}

/** The name of the photo and its room, as its tab and its bar say them. */
export const photoTitle = (record: SiteRecord | undefined) => [record?.name, record?.room].filter(Boolean).join(', ');

const KINDS: readonly unknown[] = ['photo', 'pano360', 'note'] satisfies SiteRecordKind[];
const number = (v: unknown) => (Number.isFinite(v) ? (v as number) : undefined);
const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** The host's list, without what is not a record; an older host sends none. */
export function readSiteRecords(raw: unknown): SiteRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((one: unknown) => {
    const r = one as Record<string, unknown> | null;
    const id = r && typeof r === 'object' ? text(r.id) : undefined;
    if (!r || !id || !KINDS.includes(r.kind)) return [];
    const at = r.world as { x?: unknown; y?: unknown; z?: unknown } | undefined;
    const world = at && [at.x, at.y, at.z].every(Number.isFinite) ? (at as SiteRecord['world']) : undefined;
    return [{
      id, kind: r.kind as SiteRecordKind, personal: r.personal === true, name: text(r.name), room: text(r.room), takenAt: text(r.takenAt),
      aligned: r.aligned === true, world, anchorGuid: text(r.anchorGuid), level: number(r.level),
      place: text(r.place), yaw: number(r.yaw), pitch: number(r.pitch), beside: r.beside === true,
      author: text(r.author), text: text(r.text), element: text(r.element),
    }];
  });
}

/** The kinds the list has, for the filter; one kind needs none. */
export function kindsOf(records: readonly SiteRecord[]): { kind: SiteRecordKind; count: number }[] {
  return (KINDS as readonly SiteRecordKind[])
    .map((kind) => ({ kind, count: records.filter((r) => r.kind === kind).length }))
    .filter((k) => k.count > 0);
}

export interface SiteRecordGroup<S> {
  /** `unloaded` = its room is in no open model, `unplaced` = nobody said where it belongs. */
  storey: S | 'unloaded' | 'unplaced';
  items: SiteRecord[];
}

/** By rooms (1.2 before 1.10, without a room last), in a room the newest first. */
function byRoom(a: SiteRecord, b: SiteRecord): number {
  if (!a.room !== !b.room) return a.room ? -1 : 1;
  return (a.room ?? '').localeCompare(b.room ?? '', undefined, { numeric: true }) || (b.takenAt ?? '').localeCompare(a.takenAt ?? '');
}

/** By storeys from the lowest one, then what no open model shows. `heightOf` = the height of the record or of its room's floor. */
export function recordsByStorey<S extends { elevation: number }>(
  records: readonly SiteRecord[],
  storeys: readonly S[],
  heightOf: (record: SiteRecord) => number | null,
): SiteRecordGroup<S>[] {
  const groups = new Map<SiteRecordGroup<S>['storey'], SiteRecord[]>();
  for (const one of records) {
    const height = heightOf(one);
    const known = height === null ? null : storeyBelow(storeys, height);
    const storey = known ?? (one.world || one.anchorGuid || one.level !== undefined ? 'unloaded' : 'unplaced');
    groups.set(storey, [...(groups.get(storey) ?? []), one]);
  }
  const order = (storey: SiteRecordGroup<S>['storey']) => (storey === 'unplaced' ? [2, 0] : storey === 'unloaded' ? [1, 0] : [0, storey.elevation]);
  return [...groups]
    .map(([storey, items]) => ({ storey, items: items.sort(byRoom) }))
    .sort((a, b) => order(a.storey)[0] - order(b.storey)[0] || order(a.storey)[1] - order(b.storey)[1]);
}
