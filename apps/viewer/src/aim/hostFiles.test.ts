/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { embeddingHostOrigins, hostFileIdentity } from './hostFiles.js';
import { isNoopPlan, planModelsSet } from './modelsSetPlan.js';
import { parseAutoloadUrls } from '../lib/autoload.js';
import { aimModelFileName } from './modelFile.js';
import { remoteManifestUrl } from './remoteModelCache.js';

const address = (token: string, revision = '080') =>
  `https://aim.example/aim/api/files/${token}/ifc/archive/ASR/v${revision}.ifc.gz`;

describe('host file addresses (AIM D-304)', () => {
  it('a renewed token is the same model, another revision is not', () => {
    assert.equal(hostFileIdentity(address('m1-a')), hostFileIdentity(address('m2-b')));
    const loaded = [{ url: address('m1-a'), modelId: 'a' }];
    assert.ok(isNoopPlan(planModelsSet(loaded, [address('m2-b')])));
    assert.deepEqual(planModelsSet(loaded, [address('m2-b', '081')]), { remove: ['a'], add: [address('m2-b', '081')] });
  });

  it('keeps the model name and the prepared cache next to the revision', () => {
    const url = new URL(address('m1-a'));
    assert.equal(aimModelFileName(url), 'ASR.ifc');
    assert.equal(remoteManifestUrl(url), 'https://aim.example/aim/api/files/m1-a/ifc/archive/ASR/v080.ifc-lite.json');
  });

  it('allows the origin of the embedding page, and nothing outside an iframe', () => {
    assert.deepEqual(embeddingHostOrigins(true, 'https://aim.example/aim/ifc?embed=1'), ['https://aim.example']);
    assert.deepEqual(embeddingHostOrigins(false, 'https://aim.example/'), []);
    assert.deepEqual(embeddingHostOrigins(true, ''), []);
    assert.deepEqual(embeddingHostOrigins(true, 'about:blank'), []);
    const search = `?models=${address('m1-a')},https://elsewhere.example/x.ifc`;
    assert.deepEqual(parseAutoloadUrls(search, 'https://viewer.example/', embeddingHostOrigins(true, 'https://aim.example/')), [address('m1-a')]);
  });
});
