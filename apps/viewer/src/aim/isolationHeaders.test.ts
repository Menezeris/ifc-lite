/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * COOP and COEP isolate only a top-level page. Inside the AIM iframe the host page is not isolated,
 * so without Document-Isolation-Policy there is no SharedArrayBuffer and models parse on the main thread.
 */
const ISOLATION = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
  'Document-Isolation-Policy': 'isolate-and-credentialless',
};

const read = (fromRoot: string) => readFileSync(new URL(`../../../../${fromRoot}`, import.meta.url), 'utf8');

describe('isolation headers of the viewer', () => {
  it('online: vercel.json sends all three on every path', () => {
    const { headers } = JSON.parse(read('vercel.json')) as {
      headers: { source: string; headers: { key: string; value: string }[] }[];
    };
    const every = headers.find((rule) => rule.source === '/(.*)');
    assert.deepEqual(Object.fromEntries(every?.headers.map(({ key, value }) => [key, value]) ?? []), ISOLATION);
  });

  it('localhost: the vite server (dev and preview) sends the same', () => {
    const config = read('apps/viewer/vite.config.ts');
    for (const [key, value] of Object.entries(ISOLATION)) assert.ok(config.includes(`'${key}': '${value}'`), key);
  });
});
