/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatesToReveal, groupTypesToReveal } from './frame-gates.js';

describe('frame-gates (AIM D-102)', () => {
  it('zapne len skryté triedy cieľa: miestnosť a zónu', () => {
    const off = { spaces: false, spatialZones: false, virtualElements: false };
    assert.deepEqual(gatesToReveal(['IfcSpace'], off), ['spaces']);
    assert.deepEqual(gatesToReveal(['IFCSPACE', 'IfcSpatialZone', 'IfcSpace'], off), ['spaces', 'spatialZones']);
    assert.deepEqual(gatesToReveal(['IfcVirtualElement'], off), ['virtualElements']);
    assert.deepEqual(gatesToReveal(['IfcWall', 'IfcDoor'], off), []);
    assert.deepEqual(gatesToReveal(['IfcSpace'], { spaces: true, spatialZones: false, virtualElements: false }), []);
  });

  it('a storey shown alone keeps its rooms off, one room and a group of rooms show them (AIM D-515)', () => {
    const walls = Array.from({ length: 9 }, () => 'IfcWall');
    assert.deepEqual(groupTypesToReveal([...walls, 'IfcSpace', 'IFCSPACE']), walls);
    // A zone: its rooms with their doors.
    assert.deepEqual(groupTypesToReveal(['IfcSpace', 'IfcSpace', 'IfcDoor', 'IfcDoor']), ['IfcSpace', 'IfcSpace', 'IfcDoor', 'IfcDoor']);
    assert.deepEqual(groupTypesToReveal(['IfcSpace', 'IfcDoor', 'IfcLamp']), ['IfcSpace', 'IfcDoor', 'IfcLamp']);
    assert.deepEqual(groupTypesToReveal(['IfcSpace', 'IfcSpace']), ['IfcSpace', 'IfcSpace']);
    assert.deepEqual(groupTypesToReveal([]), []);
  });
});
