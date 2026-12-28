/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchRemoteModelCache, rememberRemoteCache, remoteEntryUrl, remoteManifestUrl, STORE_MAX_BYTES } from './remoteModelCache.js';

const ARCHIVE = 'https://x.supabase.co/storage/v1/object/public/ifc/archive/ASR/v080.ifc.gz';
const MANIFEST = 'https://x.supabase.co/storage/v1/object/public/ifc/archive/ASR/v080.ifc-lite.json';
const manifest = (entries: Record<string, string>, formatVersion = 28) => ({ kind: 'ifc-lite-cache', formatVersion, entries });

describe('remoteModelCache (AIM D-290)', () => {
  it('finds the manifest only next to a revision archive', () => {
    assert.equal(remoteManifestUrl(new URL(`${ARCHIVE}?x=1`)), MANIFEST);
    assert.equal(remoteManifestUrl(new URL('https://x.supabase.co/storage/v1/object/public/ifc/ASR.ifc')), null);
  });

  it('serves only the entry of the exact key and format', () => {
    const m = manifest({ k1: 'v080.ifc-lite.gz', k2: 'v080.r1_2_3.ifc-lite' });
    assert.equal(remoteEntryUrl(MANIFEST, m, 'k1', 28), MANIFEST.replace('v080.ifc-lite.json', 'v080.ifc-lite.gz'));
    assert.equal(remoteEntryUrl(MANIFEST, m, 'k2', 28), MANIFEST.replace('v080.ifc-lite.json', 'v080.r1_2_3.ifc-lite'));
    assert.equal(remoteEntryUrl(MANIFEST, m, 'k3', 28), null);
    assert.equal(remoteEntryUrl(MANIFEST, m, 'k1', 29), null, 'another cache format is parsed instead');
    assert.equal(remoteEntryUrl(MANIFEST, { ...m, kind: 'x' }, 'k1', 28), null);
    assert.equal(remoteEntryUrl(MANIFEST, m, 'toString', 28), null, 'no prototype keys');
  });

  it('refuses entries outside the archive folder', () => {
    for (const name of ['../../ASR.ifc-lite', 'https://evil.example/a.ifc-lite', 'a/b.ifc-lite', 'v080.ifc.gz']) {
      assert.equal(remoteEntryUrl(MANIFEST, manifest({ k: name }), 'k', 28), null, name);
    }
  });

  it('returns a hit shaped like a local one and writes it through', async () => {
    const file = new File([new Uint8Array(10)], 'ASR.ifc', { lastModified: 80 });
    rememberRemoteCache(file, new URL(ARCHIVE));
    const urls: string[] = [];
    const stored: string[] = [];
    const fetch = async (url: string) => {
      urls.push(url);
      return url.endsWith('.json') ? Response.json(manifest({ key: 'v080.ifc-lite' })) : new Response(new Uint8Array([1, 2, 3]));
    };
    const hit = await fetchRemoteModelCache(file, 'key', 28, { fetch, log: () => {}, store: async (k) => { stored.push(k); } });
    assert.ok(hit);
    assert.equal((hit.buffer as Blob).size, 3);
    assert.equal(hit.lastModified, 80);
    assert.equal(hit.sourceBuffer, undefined);
    assert.deepEqual(urls, [MANIFEST, MANIFEST.replace('.ifc-lite.json', '.ifc-lite')]);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(stored, ['key']);
  });

  it('keeps a large entry out of IndexedDB and still serves it', async () => {
    const file = new File([new Uint8Array(10)], 'BIG.ifc', { lastModified: 80 });
    rememberRemoteCache(file, new URL(ARCHIVE));
    const fetch = async (url: string) => (url.endsWith('.json')
      ? Response.json(manifest({ key: 'v080.ifc-lite' }))
      : new Response(new Uint8Array(STORE_MAX_BYTES + 1)));
    let stored = 0;
    const hit = await fetchRemoteModelCache(file, 'key', 28, { fetch, log: () => {}, store: async () => { stored += 1; } });
    assert.equal((hit!.buffer as Blob).size, STORE_MAX_BYTES + 1);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(stored, 0);
  });

  it('unpacks a gzip entry', async () => {
    const file = new File([new Uint8Array(10)], 'VZT.ifc', { lastModified: 3 });
    rememberRemoteCache(file, new URL(ARCHIVE.replace('ASR', 'VZT')));
    const gz = await new Response(new Blob([new Uint8Array([7, 8, 9, 10])]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const fetch = async (url: string) => (url.endsWith('.json') ? Response.json(manifest({ key: 'v080.ifc-lite.gz' })) : new Response(gz));
    const hit = await fetchRemoteModelCache(file, 'key', 28, { fetch, log: () => {} });
    assert.deepEqual([...new Uint8Array(await (hit!.buffer as Blob).arrayBuffer())], [7, 8, 9, 10]);
  });

  it('misses without a manifest, a key, a stable lastModified or a remembered archive', async () => {
    const fetch404 = async () => new Response(null, { status: 404 });
    const known = new File(['x'], 'ASR.ifc', { lastModified: 80 });
    rememberRemoteCache(known, new URL(ARCHIVE));
    assert.equal(await fetchRemoteModelCache(known, 'key', 28, { fetch: fetch404, log: () => {} }), null);
    const noEntry = async () => Response.json(manifest({ other: 'v080.ifc-lite' }));
    assert.equal(await fetchRemoteModelCache(known, 'key', 28, { fetch: noEntry, log: () => {} }), null);
    const unstable = new File(['x'], 'ASR.ifc', { lastModified: 0 });
    rememberRemoteCache(unstable, new URL(ARCHIVE));
    let called = false;
    const spy = async () => { called = true; return new Response(null); };
    assert.equal(await fetchRemoteModelCache(unstable, 'key', 28, { fetch: spy }), null);
    assert.equal(await fetchRemoteModelCache(new File(['x'], 'b.ifc', { lastModified: 5 }), 'key', 28, { fetch: spy }), null);
    assert.equal(called, false);
    const throwing = async () => { throw new Error('offline'); };
    assert.equal(await fetchRemoteModelCache(known, 'key', 28, { fetch: throwing }), null);
  });
});
