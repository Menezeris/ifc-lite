/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { useViewerStore } from '../store/index.js';
import { getPersistedTypeVisibility } from '../store/constants.js';
import { isProvisionRow, provisionAppearance, provisionsStartOff, returnLentRooms, revealProvisionRow, revealTypes, showProvisions } from './provisions.js';

const shown = () => useViewerStore.getState().typeVisibility;

describe('the layer of proposed provisions (AIM D-411)', () => {
  beforeEach(() => {
    showProvisions(false);
    useViewerStore.setState((s) => ({ typeVisibility: { ...s.typeVisibility, spaces: false } }));
  });

  it('is lent to a shown provision and taken back with the next elements without one', () => {
    revealTypes(['IfcVirtualElement', 'IfcWall']);
    assert.equal(shown().virtualElements, true);
    revealTypes([]);
    assert.equal(shown().virtualElements, true);
    revealTypes(['IfcDoor']);
    assert.equal(shown().virtualElements, false);
  });

  it('stays when a person switched it on, and a shown room stays too', () => {
    showProvisions(true);
    revealTypes(['IfcVirtualElement']);
    revealTypes(['IfcSpace']);
    assert.deepEqual([shown().virtualElements, shown().spaces], [true, true]);
    revealTypes(['IfcWall']);
    assert.deepEqual([shown().virtualElements, shown().spaces], [true, true]);
  });

  it('is no longer lent once a person switched it off and on by the class menu', () => {
    revealTypes(['IfcVirtualElement']);
    useViewerStore.getState().toggleTypeVisibility('virtualElements');
    useViewerStore.getState().toggleTypeVisibility('virtualElements');
    revealTypes(['IfcWall']);
    assert.equal(shown().virtualElements, true);
  });

  it('"show all" takes back the rooms a command switched on, not the ones of a person (AIM D-515)', () => {
    revealTypes(['IfcSpace']);
    assert.equal(shown().spaces, true);
    returnLentRooms();
    assert.equal(shown().spaces, false);
    revealTypes(['IfcSpace']);
    useViewerStore.getState().toggleTypeVisibility('spaces');
    useViewerStore.getState().toggleTypeVisibility('spaces');
    returnLentRooms();
    assert.equal(shown().spaces, true);
  });

  it('starts off also after a visit that left it on, and the next model does not bring it back', () => {
    useViewerStore.getState().toggleTypeVisibility('virtualElements');
    provisionsStartOff();
    assert.equal(shown().virtualElements, false);
    assert.equal(getPersistedTypeVisibility().virtualElements, false);
  });

  it('a row of the tree says hidden while the class is off, and its eye switches the class on (AIM D-444)', () => {
    const row = { type: 'element' as const, ifcType: 'IfcVirtualElement' };
    const wall = { type: 'element' as const, ifcType: 'IfcWall' };
    const drawn = { nodeHidden: false, visibilityAction: 'hide' as const, outsideIsolation: false };
    assert.deepEqual(provisionAppearance(row, drawn, false), { nodeHidden: true, visibilityAction: 'show', outsideIsolation: false });
    assert.equal(provisionAppearance(row, drawn, true), drawn);
    assert.equal(provisionAppearance(wall, drawn, false), drawn);
    assert.equal(isProvisionRow({ type: 'IfcBuildingStorey', ifcType: 'IfcVirtualElement' }), false);
    assert.equal(revealProvisionRow(wall), false);
    assert.equal(shown().virtualElements, false);
    assert.equal(revealProvisionRow(row), true);
    assert.equal(shown().virtualElements, true);
    assert.equal(revealProvisionRow(row), false);
  });
});
