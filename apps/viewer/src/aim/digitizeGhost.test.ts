/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GHOST_ELEMENT_HEIGHT, proposalGhosts } from './digitizeGhost.js';
import type { DigitizeCandidate } from './digitizePlan.js';

const ID: [number, number, number, number, number, number] = [0.01, 0, 0, 0, 0.01, 0];
const ZERO = { x: 0, y: 0, z: 0 };

const room: DigitizeCandidate = {
  id: 'r', page: 1, kind: 'room', outline_pt: [[0, 0], [100, 0], [100, 100], [0, 100]],
  label: '101', long_name: 'Izba', ifc_type: 'IfcSpace', confidence: 0.7, state: 'proposed',
};
const door: DigitizeCandidate = {
  id: 'd', page: 1, kind: 'element', outline_pt: [50, 0], label: 'D1', long_name: null, ifc_type: 'IfcDoor', confidence: 0.9, state: 'proposed',
};

describe('proposal ghosts', () => {
  it('draws a room as a prism on the storey and an element as an upright line', () => {
    const ghosts = proposalGhosts([room, door], 1, { affine: ID, storeyZ: 3 }, ZERO, 2.5);
    assert.equal(ghosts.length, 2);
    const r = ghosts[0];
    assert.equal(r.segments.length, 12);
    // page (100, 0) pt -> 1 m east; world y = IFC Z, world z = -IFC Y
    assert.deepEqual(r.segments[0], [{ x: 0, y: 3, z: -0 }, { x: 1, y: 3, z: -0 }]);
    assert.equal(r.segments[1][0].y, 5.5);
    const d = ghosts[1];
    assert.deepEqual(d.segments[0][1], { x: 0.5, y: 3 + GHOST_ELEMENT_HEIGHT, z: -0 });
  });

  it('leaves out other pages, decided proposals and broken outlines', () => {
    const ghosts = proposalGhosts([
      { ...room, page: 2 },
      { ...room, id: 'x', state: 'confirmed' },
      { ...room, id: 'y', outline_pt: [[0, 0], [1, 1]] },
    ], 1, { affine: ID, storeyZ: 0 }, ZERO);
    assert.deepEqual(ghosts, []);
  });
});
