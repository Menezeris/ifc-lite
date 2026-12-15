/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createPdfDocCache } from './pdfDocCache.js';

function fakeOpen() {
  const opened: string[] = [];
  const destroyed: string[] = [];
  const open = async (url: string) => {
    opened.push(url);
    return { url, loadingTask: { destroy: () => void destroyed.push(url) } };
  };
  return { open, opened, destroyed };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('pdfDocCache (AIM 15 Dec)', () => {
  it('opens a document once and reuses it after its tab is left', async () => {
    const f = fakeOpen();
    const cache = createPdfDocCache(f.open, 2);
    const a = cache.acquire('a.pdf');
    await a.doc;
    a.release();
    const again = cache.acquire('a.pdf');
    await again.doc;
    assert.deepEqual(f.opened, ['a.pdf']);
    assert.deepEqual(f.destroyed, []);
  });

  it('destroys the least recently used idle document past the limit, never a held one', async () => {
    let t = 0;
    const f = fakeOpen();
    const cache = createPdfDocCache(f.open, 1, () => ++t);
    const held = cache.acquire('held.pdf');
    for (const url of ['a.pdf', 'b.pdf']) {
      const h = cache.acquire(url);
      await h.doc;
      h.release();
    }
    await flush();
    assert.deepEqual(f.destroyed, ['a.pdf']);
    assert.deepEqual(cache.keys().sort(), ['b.pdf', 'held.pdf']);
    held.release();
  });

  it('does not keep a failed open', async () => {
    const cache = createPdfDocCache(async () => {
      throw new Error('nope');
    });
    const h = cache.acquire('x.pdf');
    await assert.rejects(h.doc);
    await flush();
    assert.deepEqual(cache.keys(), []);
  });
});
