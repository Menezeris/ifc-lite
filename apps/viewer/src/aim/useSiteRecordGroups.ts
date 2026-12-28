/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The records in the order of the ribbon's list (AIM D-448), which is also the order of the places to go through (AIM D-453). */

import { useMemo } from 'react';

import { useFloorplanView } from '@/hooks/useFloorplanView';
import { useViewerStore } from '@/store';
import { anchorBoundsLookup, useModelOffset, type ModelsLike } from './capturePinPlace.js';
import { recordsByStorey, type SiteRecord, type SiteRecordGroup } from './siteRecordList.js';

type Storey = ReturnType<typeof useFloorplanView>['storeyOptions'][number];

export function useSiteRecordGroups(records: readonly SiteRecord[]): SiteRecordGroup<Storey>[] {
  const models = useViewerStore((s) => s.models);
  const { storeyOptions } = useFloorplanView();
  const offset = useModelOffset();
  // The rooms are measured only when the models or the records change.
  return useMemo(() => {
    const boundsOf = anchorBoundsLookup(models as unknown as ModelsLike, records.length);
    return recordsByStorey(records, storeyOptions, (r) => {
      const y = r.world?.y ?? (r.anchorGuid ? boundsOf(r.anchorGuid)?.min.y : undefined);
      return y === undefined ? (r.level ?? null) : y + offset.y;
    });
  }, [records, models, storeyOptions, offset]);
}
