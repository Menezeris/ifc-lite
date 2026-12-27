/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { panoramasByStorey, readPanoramas } from './panoramaList.js';

describe('the list of 360 photos (AIM D-421)', () => {
  it('takes only what is a photo from the host', () => {
    assert.deepEqual(readPanoramas(undefined), []);
    const [one, ...rest] = readPanoramas([{ id: 'a', room: '1.10', aligned: 'yes', world: { x: 1, y: 'b', z: 2 } }, { room: 'x' }, null]);
    assert.equal(rest.length, 0);
    assert.deepEqual([one.id, one.room, one.aligned, one.world], ['a', '1.10', false, undefined]);
  });

  it('puts every photo on the storey it stands on, the unknown ones last', () => {
    const storeys = [{ name: '2NP', elevation: 3 }, { name: '1NP', elevation: 0 }];
    const heights: Record<string, number | null> = { up: 4.6, down: 1.5, floor: 2.9, lost: null };
    const list = Object.keys(heights).map((id) => ({ id, aligned: false }));
    const groups = panoramasByStorey(list, storeys, (p) => heights[p.id]);
    assert.deepEqual(groups.map((g) => [g.storey?.name ?? null, g.items.map((p) => p.id)]), [['1NP', ['down']], ['2NP', ['up', 'floor']], [null, ['lost']]]);
  });
});
