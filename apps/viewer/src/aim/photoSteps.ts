/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Where one can go from a photo (AIM D-453): another date of the same place, another place with a photo. Without a store and
 * React; AimPhotoSteps.tsx shows it. The host says which photos share a place (AIM D-284); the places go in the order of the
 * list of records, by storeys and rooms.
 */

import type { SiteRecord, SiteRecordGroup } from './siteRecordList.js';

export interface PhotoStep {
  /** The newest photo of the place: what one sees on coming there. */
  record: SiteRecord;
  key: string;
}

export interface PhotoSteps {
  /** The photos of this place, the oldest first; `date` = the open one. */
  dates: SiteRecord[];
  date: number;
  places: PhotoStep[];
  place: number;
}

export const placeKey = (record: SiteRecord) => record.place ?? record.id;

const byTime = (a: SiteRecord, b: SiteRecord) => (a.takenAt ?? '').localeCompare(b.takenAt ?? '');

/**
 * `linked` = beside the model only 360 photos turn with it, and only a place an open model has can be shown there. The open
 * photo is always one of them. Null when it is not on the list.
 */
export function photoSteps(groups: readonly SiteRecordGroup<unknown>[], openId: string, linked: boolean): PhotoSteps | null {
  const open = groups.flatMap((g) => g.items).find((r) => r.id === openId);
  if (!open || open.kind === 'note') return null;
  const fits = (r: SiteRecord) => r.id === openId || (linked ? r.kind === 'pano360' : r.kind !== 'note');
  const places = new Map<string, SiteRecord[]>();
  for (const { storey, items } of groups) {
    for (const r of items) {
      const nowhere = storey === 'unplaced' || (linked && storey === 'unloaded');
      if (!fits(r) || (nowhere && placeKey(r) !== placeKey(open))) continue;
      places.set(placeKey(r), [...(places.get(placeKey(r)) ?? []), r]);
    }
  }
  const dates = [...(places.get(placeKey(open)) ?? [])].sort(byTime);
  const steps = [...places].map(([key, items]) => ({ key, record: [...items].sort(byTime).at(-1)! }));
  return {
    dates,
    date: dates.findIndex((r) => r.id === openId),
    places: steps,
    place: steps.findIndex((s) => s.key === placeKey(open)),
  };
}
