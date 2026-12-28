/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { countTypes, orderByPlace, parseSelectAt, typeMatches } from './selectAtPlan.js';

const POINTS = [
  { id: 1, x: 10, y: 20 },
  { id: 2, x: 400, y: 290 },
  { id: 3, x: 790, y: 150 },
  { id: 4, x: 410, y: 160 },
];

describe('SELECT at: plan (AIM D-422)', () => {
  it('orders from the asked edge: y grows downwards on the screen', () => {
    const first = (place: Parameters<typeof orderByPlace>[1]) => orderByPlace(POINTS, place, 800, 300).map((p) => p.id);
    assert.deepEqual(first('bottom'), [2, 4, 3, 1]);
    assert.deepEqual(first('top'), [1, 3, 4, 2]);
    assert.deepEqual(first('left'), [1, 2, 4, 3]);
    assert.deepEqual(first('right'), [3, 4, 2, 1]);
    assert.equal(first('center')[0], 4);
  });

  it('reads the wire: defaults, and refuses what it does not know', () => {
    assert.deepEqual(parseSelectAt({ place: 'bottom' }), { place: 'bottom', types: [], nth: 1 });
    assert.deepEqual(parseSelectAt({ place: 'left', types: ['IfcDoor'], nth: 2 }), { place: 'left', types: ['IfcDoor'], nth: 2 });
    for (const bad of [null, {}, { place: 'under' }, { place: 'top', types: 'IfcDoor' }, { place: 'top', types: ['door'] }, { place: 'top', nth: 0 }, { place: 'top', nth: 1.5 }]) {
      assert.equal(parseSelectAt(bad), null);
    }
  });

  it('class: letter case and StandardCase do not matter, no class = any', () => {
    assert.ok(typeMatches('IfcWallStandardCase', ['IfcWall']));
    assert.ok(typeMatches('IfcAirTerminal', ['IFCAIRTERMINAL']));
    assert.equal(typeMatches('IfcDuctSegment', ['IfcAirTerminal']), false);
    assert.ok(typeMatches('IfcDuctSegment', []));
  });

  it('says what is seen, the most frequent first', () => {
    assert.equal(countTypes(['IfcWall', 'IfcDoor', 'IfcWall']), 'IfcWall 2, IfcDoor 1');
  });
});
