/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';

import { followStoreyCut, onStoreChangeForCut, stopStoreyCutFollow, type StoreyCutPlace } from './storeyCutFollow.js';

const plane = (position: number, enabled = true, axis = 'down') => ({ sectionPlane: { axis, position, enabled } });

describe('storeyCutFollow (laptop 24 Dec, L: 0.09 m after switching packages)', () => {
  beforeEach(() => stopStoreyCutFollow());

  it('places the cut again when the range of the scene changed under it', () => {
    let now: StoreyCutPlace = { key: 'asr', position: 40 };
    const applied: number[] = [];
    followStoreyCut(now, () => now, (p) => applied.push(p));
    now = { key: 'ocb2', position: 12 };
    onStoreChangeForCut(plane(40));
    assert.deepStrictEqual(applied, [12]);
    // the cut it placed is still followed
    now = { key: 'ocb2-full', position: 15 };
    onStoreChangeForCut(plane(12));
    assert.deepStrictEqual(applied, [12, 15]);
  });

  it('leaves the cut alone once the person moved or closed it', () => {
    let now: StoreyCutPlace = { key: 'a', position: 40 };
    const applied: number[] = [];
    followStoreyCut(now, () => now, (p) => applied.push(p));
    onStoreChangeForCut(plane(55)); // moved by hand
    now = { key: 'b', position: 10 };
    onStoreChangeForCut(plane(55));
    assert.strictEqual(applied.length, 0);
    followStoreyCut({ key: 'a', position: 40 }, () => now, (p) => applied.push(p));
    onStoreChangeForCut(plane(40, false)); // closed
    onStoreChangeForCut(plane(40));
    assert.strictEqual(applied.length, 0);
  });

  it('waits while the range is not known and does nothing when it did not change', () => {
    let now: StoreyCutPlace | null = null;
    const applied: number[] = [];
    followStoreyCut({ key: 'a', position: 40 }, () => now, (p) => applied.push(p));
    onStoreChangeForCut(plane(40));
    now = { key: 'a', position: 40 };
    onStoreChangeForCut(plane(40));
    assert.strictEqual(applied.length, 0);
  });
});
