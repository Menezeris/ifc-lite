/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { backHome, homeOf } from './wallDraftFit.js';
import { changesOf, draftOf, moveCorner, normalOf, slideWall, type PlanWall } from './wallPlan.js';

/** A room 4 x 3 m with a partition from the middle of the long wall, corners shared. */
const ROOM: PlanWall[] = [
  { i: 0, a: [0, 0], b: [4, 0], t: 0.2 },
  { i: 1, a: [4, 0], b: [4, 3], t: 0.2 },
  { i: 2, a: [4, 3], b: [0, 3], t: 0.2 },
  { i: 3, a: [0, 3], b: [0, 0], t: 0.2 },
  { i: 4, a: [2, 0], b: [2, 3], t: 0.1 },
];

describe('a wall dragged back to its line (Samuel 24 Dec)', () => {
  it('knows how far the wall is from where it stood', () => {
    const start = draftOf(ROOM);
    const away = slideWall(start, 'w4', 0.3);
    const n = normalOf(away.walls.find((w) => w.key === 'w4')!);
    assert.ok(Math.abs(Math.abs(homeOf(away, 'w4', n)!) - 0.3) < 1e-9);
    assert.equal(homeOf(start, 'w4', n), 0);
  });

  it('takes the draft from before the slides, so nothing is left changed', () => {
    const start = draftOf(ROOM);
    const once = slideWall(start, 'w1', 0.4);
    const twice = slideWall(once, 'w1', 0.2);
    assert.ok(changesOf(twice).length > 0);
    assert.equal(backHome([start, once], twice, 'w1'), start);
    assert.deepEqual(changesOf(backHome([start, once], twice, 'w1')!), []);
  });

  it('does not undo another change made in between', () => {
    const start = draftOf(ROOM);
    const slid = slideWall(start, 'w4', 0.5);
    const corner = moveCorner(slid, 'w2', 'b', [-0.5, 3]);
    assert.equal(backHome([start, slid], corner, 'w4'), null);
  });
});
