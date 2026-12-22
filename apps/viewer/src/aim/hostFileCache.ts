/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Downloaded revision archives of the AIM host kept in this browser (AIM D-307).
 *
 * The host asks on every open whether the person may open the file now and then redirects to an address that lives a
 * minute, so the browser's own HTTP cache never has a hit and each open would download the model again. An archive
 * (`.../archive/<MODEL>/vNNN.ifc.gz`) is never rewritten, so its bytes are kept here under the address without the
 * token, and the host is asked only about the right (`?check=1`, 204 = yes). Any other answer is handed on: a person
 * who lost the right does not get the kept copy.
 */

import { hostFileIdentity } from './hostFiles.js';

const CACHE_NAME = 'aim-host-files-v1';
const HOST_ARCHIVE_RE = /\/api\/files\/[^/]+\/ifc\/archive\/[^/]+\/v\d+\.ifc\.gz$/i;
/** Oldest first out. An archive has a few MB. */
export const MAX_KEPT_FILES = 12;

export interface HostFileDeps {
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  /** The Cache API; it is missing outside a secure context and may refuse in a private window. */
  openCache?: () => Promise<Cache | null>;
}

async function browserCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

async function keep(cache: Cache, key: string, res: Response): Promise<void> {
  try {
    await cache.put(key, res);
    const kept = await cache.keys();
    await Promise.all(kept.slice(0, Math.max(0, kept.length - MAX_KEPT_FILES)).map((old) => cache.delete(old)));
  } catch {
    /* no room: the next open downloads again */
  }
}

/** `fetch` for a model address; an archive of the host comes from this browser when the host still allows it. */
export async function fetchModelFile(address: string, init?: RequestInit, deps: HostFileDeps = {}): Promise<Response> {
  const doFetch = deps.fetch ?? ((u: string, i?: RequestInit) => fetch(u, i));
  const url = new URL(address);
  if (!HOST_ARCHIVE_RE.test(url.pathname)) return doFetch(address, init);
  url.hash = '';
  const key = hostFileIdentity(url.href);
  const cache = await (deps.openCache ?? browserCache)();
  const kept = await cache?.match(key).catch(() => undefined);
  if (kept) {
    const check = new URL(url.href);
    check.searchParams.set('check', '1');
    const answer = await doFetch(check.href, init);
    if (answer.status === 204) return kept;
    if (!answer.ok) return answer;
    await answer.body?.cancel(); // a host that does not know the question sent the file
  }
  const res = await doFetch(url.href, init);
  if (cache && res.status === 200) void keep(cache, key, res.clone());
  return res;
}
