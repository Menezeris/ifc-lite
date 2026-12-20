/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert';

import { metaFromWire, packageOptions, passesUnderlayFilter, type UnderlayMeta } from './underlayMeta.js';

describe('underlay package and status (Samuel 20. 12.)', () => {
  it('keeps only valid wire fields', () => {
    assert.deepStrictEqual(metaFromWire({ packageId: 'p1', packageName: 'G1', status: 'digitized' }), {
      packageId: 'p1',
      packageName: 'G1',
      status: 'digitized',
    });
    assert.deepStrictEqual(metaFromWire({ packageId: 'p1' }), { packageId: 'p1', packageName: 'p1' });
    assert.deepStrictEqual(metaFromWire({ packageId: 3, status: 'weird' }), {});
  });

  it('lists packages with counts', () => {
    const meta = new Map<string, UnderlayMeta>([
      ['a', { packageId: 'p1', packageName: 'G1' }],
      ['b', { packageId: 'p1', packageName: 'G1' }],
      ['c', { packageId: 'p2', packageName: 'G2' }],
      ['d', {}],
    ]);
    assert.deepStrictEqual(packageOptions(meta, ['a', 'b', 'c', 'd', 'x']), [
      { id: 'p1', name: 'G1', count: 2 },
      { id: 'p2', name: 'G2', count: 1 },
    ]);
  });

  it('filters by package and status', () => {
    const inP1: UnderlayMeta = { packageId: 'p1', status: 'digitized' };
    assert.ok(passesUnderlayFilter(inP1, 'all', 'all'));
    assert.ok(passesUnderlayFilter(inP1, { id: 'p1' }, 'digitized'));
    assert.equal(passesUnderlayFilter(inP1, { id: 'p2' }, 'all'), false);
    assert.equal(passesUnderlayFilter(inP1, 'none', 'all'), false);
    assert.equal(passesUnderlayFilter(inP1, 'all', 'reference'), false);
    // no meta = a reference drawing outside packages
    assert.ok(passesUnderlayFilter(undefined, 'none', 'reference'));
    assert.equal(passesUnderlayFilter(undefined, { id: 'p1' }, 'all'), false);
  });
});
