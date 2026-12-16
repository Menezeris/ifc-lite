/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-290 glue for the loader: the prepared cache of an AIM archive (remoteModelCache.ts) in the cache format
 * this viewer reads, written through to the local cache so the next open needs no download.
 */

import { FORMAT_VERSION } from '@ifc-lite/cache';
import { setCached, type CacheResult } from '../services/cacheService.js';
import { fetchRemoteModelCache } from './remoteModelCache.js';

export function fetchAimRemoteCache(file: File, cacheKey: string): Promise<CacheResult | null> {
  return fetchRemoteModelCache(file, cacheKey, FORMAT_VERSION, {
    store: (key, data, fileName, fileSize, lastModified) => setCached(key, data, fileName, fileSize, undefined, { lastModified }),
  }).catch(() => null);
}
