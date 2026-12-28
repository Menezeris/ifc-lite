/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { useViewerStore } from '../store/index.js';
import { hasProvisions, revealTypes, showProvisions } from './provisions.js';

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

  it('exists only where a loaded model has provisions', () => {
    const store = (ids: number[]) => ({ entityIndex: { byType: new Map([['IFCVIRTUALELEMENT', ids]]) } }) as never;
    assert.equal(hasProvisions({ models: new Map(), ifcDataStore: null }), false);
    assert.equal(hasProvisions({ models: new Map([['a', { ifcDataStore: store([]) } as never]]), ifcDataStore: null }), false);
    assert.equal(hasProvisions({ models: new Map([['a', { ifcDataStore: store([5]) } as never]]), ifcDataStore: null }), true);
  });
});
