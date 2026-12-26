/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-290: the parsed model cache prepared once on the server when a revision is published.
 *
 * Next to a revision archive (`.../archive/<MODEL>/vNNN.ifc.gz`) AIM writes the same `.ifc-lite` binary
 * cache this viewer writes to IndexedDB after a first open (gzip, `vNNN.ifc-lite.gz`), plus a manifest
 * `vNNN.ifc-lite.json` = `{ kind, formatVersion, entries: { <cacheKey>: <file next to it> } }`. The keys
 * are the viewer's own cache keys (`buildGeometryCacheKey` + `federatedCacheKey`), so a load whose local
 * cache misses can ask for exactly the entry it would have read: same source bytes, format, geometry
 * revision, fidelity flags and federation origin. Anything else (another format, `exact` mode, merged
 * layers, a different anchor) has no entry and the model is parsed as before.
 *
 * The entry is served through the normal cache-hit path; up to `STORE_MAX_BYTES` it is also written to IndexedDB, so
 * the next open is local. A missing manifest, a timeout or a broken file only costs the miss it replaces.
 */

import type { CacheResult } from '../services/cacheService.js';

const ARCHIVE_RE = /\/archive\/[^/]+\/v\d+\.ifc\.gz$/i;
const MANIFEST_KIND = 'ifc-lite-cache';
const MANIFEST_TIMEOUT_MS = 4_000;
const ENTRY_TIMEOUT_MS = 120_000;
/**
 * D-387: a larger entry is not copied to IndexedDB. The copy would be a second and a third time the entry in memory, at
 * the moment an open needs the most of it; the browser keeps the packed file in its HTTP cache (it is immutable).
 */
export const STORE_MAX_BYTES = 128 * 1024 * 1024;

/** The models whose archive may have a prepared cache, by the `File` handed to the loader. */
const manifests = new WeakMap<File, string>();

/** `.../archive/ASR/v080.ifc.gz` -> `.../archive/ASR/v080.ifc-lite.json`, or null for any other URL. */
export function remoteManifestUrl(url: URL): string | null {
  if (!ARCHIVE_RE.test(url.pathname)) return null;
  const out = new URL(url.href);
  out.pathname = out.pathname.replace(/\.ifc\.gz$/i, '.ifc-lite.json');
  out.search = '';
  out.hash = '';
  return out.href;
}

/** Remembers where the prepared cache of a downloaded archive would be. */
export function rememberRemoteCache(file: File, url: URL): void {
  const manifest = remoteManifestUrl(url);
  if (manifest) manifests.set(file, manifest);
}

export interface RemoteCacheManifest {
  kind: string;
  formatVersion: number;
  entries: Record<string, string>;
}

/** The entry file of `cacheKey`, resolved next to the manifest, or null when the manifest has none. */
export function remoteEntryUrl(manifestUrl: string, manifest: unknown, cacheKey: string, formatVersion: number): string | null {
  if (!manifest || typeof manifest !== 'object') return null;
  const m = manifest as Partial<RemoteCacheManifest>;
  if (m.kind !== MANIFEST_KIND || m.formatVersion !== formatVersion) return null;
  const name = m.entries && Object.prototype.hasOwnProperty.call(m.entries, cacheKey) ? m.entries[cacheKey] : undefined;
  // A bare file name only: the entry lives next to the manifest, never elsewhere.
  if (typeof name !== 'string' || !/^[A-Za-z0-9._-]+\.ifc-lite(\.gz)?$/.test(name)) return null;
  return new URL(name, manifestUrl).href;
}

export interface RemoteCacheDeps {
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Writes the served entry to the local cache (IndexedDB) so the next open is local. */
  store?: (cacheKey: string, data: ArrayBuffer, fileName: string, fileSize: number, lastModified: number) => Promise<unknown>;
  log?: (message: string) => void;
}

async function fetchWithin(doFetch: NonNullable<RemoteCacheDeps['fetch']>, url: string, ms: number): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await doFetch(url, { signal: controller.signal });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    // The body is read under the same budget: a stalled entry must not hold the load.
    const blob = await res.blob();
    return new Response(blob, { headers: res.headers });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The entry as stored (gzip, unpacked here: Storage serves it without Content-Encoding) or as it is. */
async function unpack(blob: Blob): Promise<Blob | null> {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head.length < 2 || head[0] !== 0x1f || head[1] !== 0x8b) return blob;
  try {
    return await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  } catch {
    return null;
  }
}

/**
 * The prepared cache entry of `file` for `cacheKey`, shaped like a local hit, or null.
 * `formatVersion` is the cache format this viewer reads (`FORMAT_VERSION` of `@ifc-lite/cache`).
 */
export async function fetchRemoteModelCache(
  file: File,
  cacheKey: string,
  formatVersion: number,
  deps: RemoteCacheDeps = {},
): Promise<CacheResult | null> {
  const manifestUrl = manifests.get(file);
  // The hit is validated by the archive's stable lastModified (modelFile.ts); without one it cannot be served.
  if (!manifestUrl || !file.lastModified) return null;
  const doFetch = deps.fetch ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const log = deps.log ?? ((message: string) => console.log(message));
  const started = performance.now();
  const manifestRes = await fetchWithin(doFetch, manifestUrl, MANIFEST_TIMEOUT_MS);
  if (!manifestRes) return null;
  let manifest: unknown;
  try {
    manifest = await manifestRes.json();
  } catch {
    return null;
  }
  const entryUrl = remoteEntryUrl(manifestUrl, manifest, cacheKey, formatVersion);
  if (!entryUrl) {
    log(`[aim] prepared cache: no entry for ${cacheKey}`);
    return null;
  }
  const entryRes = await fetchWithin(doFetch, entryUrl, ENTRY_TIMEOUT_MS);
  if (!entryRes) return null;
  const buffer = await unpack(await entryRes.blob());
  if (!buffer || buffer.size === 0) return null;
  log(`[aim] prepared cache: ${file.name} ${(buffer.size / 1048576).toFixed(1)} MB in ${Math.round(performance.now() - started)} ms`);
  if (deps.store && buffer.size <= STORE_MAX_BYTES) {
    const store = deps.store;
    void buffer.arrayBuffer()
      .then((data) => store(cacheKey, data, file.name, file.size, file.lastModified))
      .catch(() => undefined);
  }
  return { buffer, lastModified: file.lastModified };
}
