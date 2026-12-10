/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { federatedCacheKey } from './federatedCacheKey.js';

describe('federatedCacheKey (AIM #308)', () => {
  it('keeps the plain key without a shared origin', () => {
    assert.equal(federatedCacheKey('k'), 'k');
  });
  it('adds the shared origin in millimetres, filename-safe', () => {
    const key = federatedCacheKey('k', { x: 1.2344, y: -2, z: 0 });
    assert.equal(key, 'k-r1234_-2000_0');
    assert.match(key, /^[A-Za-z0-9_-]+$/);
  });
  it('tells two anchors apart', () => {
    assert.notEqual(federatedCacheKey('k', { x: 0, y: 0, z: 0 }), federatedCacheKey('k', { x: 0.01, y: 0, z: 0 }));
  });
});
