/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert';

import { setSupplementalPropertySource, withSupplementalPropertySets } from '@ifc-lite/parser';
import { SOURCE } from './bridge-core.js';
import { aimPropertyIndex, earlierGuids, handleAimProperties, isAimPropertiesWire, platformValuesOf, useAimProperties, withoutPlatformSet, type AimPropertiesWire } from './aimProperties.js';

const WIRE: AimPropertiesWire = {
  version: 1,
  pset: 'Tect_Platform',
  properties: ['Room', 'Model', 'Status'],
  elements: {
    G1: ['3.02', 'VZT v012', 'WIP'],
    G2: [null, 'ASR v080', 'Published'],
    G3: [null, null, null],
  },
  shown: { G1: ['Room'] },
};

const store = (guid: string) => ({ entities: { getGlobalId: () => guid } });

describe('AIM_PROPERTIES_LOAD (D-249)', () => {
  afterEach(() => setSupplementalPropertySource(null));

  it('accepts the compact wire and rejects a row of the wrong width or an unknown version', () => {
    assert.ok(isAimPropertiesWire(WIRE));
    assert.ok(!isAimPropertiesWire({ ...WIRE, version: 2 }));
    assert.ok(!isAimPropertiesWire({ ...WIRE, elements: { G1: ['only one'] } }));
    assert.ok(!isAimPropertiesWire({ ...WIRE, elements: { G1: [1, null, null] } }));
    assert.ok(!isAimPropertiesWire({ ...WIRE, properties: [] }));
  });

  it('indexes only elements with a value and only their filled properties', () => {
    const index = aimPropertyIndex(WIRE);
    assert.deepStrictEqual([...index.keys()], ['G1', 'G2']);
    assert.deepStrictEqual(index.get('G2')?.[0].properties.map((p) => [p.name, p.value]), [
      ['Model', 'ASR v080'],
      ['Status', 'Published'],
    ]);
  });

  it('a bridge push installs the values as a read-only set after the file sets', () => {
    assert.strictEqual(handleAimProperties({ source: SOURCE, type: 'AIM_PROPERTIES_LOAD', data: WIRE }), true);
    const sets = withSupplementalPropertySets(store('G1'), 1, [{ name: 'Pset_WallCommon', properties: [] }]);
    assert.deepStrictEqual(sets.map((set) => set.name), ['Pset_WallCommon', 'Tect_Platform']);
    assert.strictEqual(withSupplementalPropertySets(store('G9'), 1, []).length, 0);
  });

  it('the panel leaves the set out and shows only what the host names for the element (D-381)', () => {
    handleAimProperties({ source: SOURCE, type: 'AIM_PROPERTIES_LOAD', data: WIRE });
    const sets = withSupplementalPropertySets(store('G1'), 1, [{ name: 'Pset_WallCommon', properties: [] }]);
    assert.deepStrictEqual(withoutPlatformSet(sets).map((set) => set.name), ['Pset_WallCommon']);
    const { wire } = useAimProperties.getState();
    assert.deepStrictEqual(platformValuesOf(wire, 'G1'), [{ name: 'Room', value: '3.02' }]);
    assert.deepStrictEqual(platformValuesOf(wire, 'G2'), []);
    // a host from before D-381 names nothing
    assert.ok(isAimPropertiesWire({ ...WIRE, shown: undefined }));
    assert.deepStrictEqual(platformValuesOf({ ...WIRE, shown: undefined }, 'G1'), []);
    // named without a value: nothing to show; names that are no list: the message is not taken
    assert.deepStrictEqual(platformValuesOf({ ...WIRE, shown: { G2: ['Room', 'Model'] } }, 'G2'), [{ name: 'Model', value: 'ASR v080' }]);
    assert.ok(!isAimPropertiesWire({ ...WIRE, shown: { G1: 'Room' } }));
  });

  it('names an earlier GlobalId only when the element has changed it (D-381)', () => {
    const now = { guid: 'G1', validFrom: '2026-12-01', active: true };
    const before = { guid: 'G0', validFrom: '2026-07-01', validUntil: '2026-12-01', active: false };
    assert.deepStrictEqual(earlierGuids([now]), []);
    assert.deepStrictEqual(earlierGuids([now, before]), [before]);
    assert.deepStrictEqual(earlierGuids(undefined), []);
  });

  it('ignores other messages', () => {
    assert.strictEqual(handleAimProperties({ source: SOURCE, type: 'AIM_DERIVATIONS_LOAD', layer: {} }), false);
    assert.strictEqual(handleAimProperties({ source: 'other', type: 'AIM_PROPERTIES_LOAD', data: WIRE }), false);
  });
});
