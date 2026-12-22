/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchModelFile, MAX_KEPT_FILES } from './hostFileCache.js';

const at = (token: string, rev = '079') => `https://aim.test/aim/api/files/${token}/ifc/archive/ASR/v${rev}.ifc.gz`;

function browser(right: () => number) {
  const store = new Map<string, Response>();
  const cache = {
    match: async (key: string) => store.get(key)?.clone(),
    put: async (key: string, res: Response) => { store.set(key, res); },
    keys: async () => [...store.keys()],
    delete: async (key: string) => store.delete(key),
  } as unknown as Cache;
  const calls: string[] = [];
  const doFetch = async (url: string) => {
    calls.push(url);
    if (right() !== 200) return new Response('no', { status: right() });
    return url.includes('check=1') ? new Response(null, { status: 204 }) : new Response('bytes');
  };
  const open = async (url: string) => {
    const res = await fetchModelFile(url, undefined, { fetch: doFetch, openCache: async () => cache });
    const out = { status: res.status, text: await res.text() };
    await new Promise((resolve) => setTimeout(resolve, 0));
    return out;
  };
  return { open, calls, store };
}

describe('archives of the host kept in the browser (AIM D-307)', () => {
  it('downloads an archive once and then only asks about the right, also with a renewed address', async () => {
    const b = browser(() => 200);
    assert.deepEqual(await b.open(`${at('one')}#label=ASR`), { status: 200, text: 'bytes' });
    assert.deepEqual(await b.open(at('two')), { status: 200, text: 'bytes' });
    assert.deepEqual(b.calls, [at('one'), `${at('two')}?check=1`]);
  });

  it('never hands out the kept copy to a person who lost the right', async () => {
    let status = 200;
    const b = browser(() => status);
    await b.open(at('one'));
    status = 404;
    assert.equal((await b.open(at('one'))).status, 404);
    status = 401;
    assert.equal((await b.open(at('one'))).status, 401);
  });

  it('keeps only immutable archives of the host and only the last ones', async () => {
    const b = browser(() => 200);
    await b.open('https://aim.test/aim/api/files/t/ifc/ASR.ifc?rev=79');
    await b.open('https://x.supabase.co/storage/v1/object/public/ifc/archive/ASR/v079.ifc.gz');
    assert.equal(b.store.size, 0);
    for (let rev = 100; rev < 100 + MAX_KEPT_FILES + 3; rev++) await b.open(at('t', String(rev)));
    assert.equal(b.store.size, MAX_KEPT_FILES);
    assert.equal([...b.store.keys()].some((key) => key.includes('v100.')), false);
  });

  it('works without the Cache API', async () => {
    const res = await fetchModelFile(at('t'), undefined, { fetch: async () => new Response('bytes'), openCache: async () => null });
    assert.equal(await res.text(), 'bytes');
  });
});
