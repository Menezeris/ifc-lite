/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert';

import { setSupplementalPropertySource, withSupplementalPropertySets } from '@ifc-lite/parser';
import { SOURCE } from './bridge-core.js';
import { aimPropertyIndex, handleAimProperties, isAimPropertiesWire, type AimPropertiesWire } from './aimProperties.js';

const WIRE: AimPropertiesWire = {
  version: 1,
  pset: 'AIM',
  properties: ['Miestnosť', 'Vrstva', 'Stav'],
  elements: {
    G1: ['3.02', 'VZT v012', 'WIP'],
    G2: [null, 'ASR v080', 'Published'],
    G3: [null, null, null],
  },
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
      ['Vrstva', 'ASR v080'],
      ['Stav', 'Published'],
    ]);
  });

  it('a bridge push installs the values as a read-only set after the file sets', () => {
    assert.strictEqual(handleAimProperties({ source: SOURCE, type: 'AIM_PROPERTIES_LOAD', data: WIRE }), true);
    const sets = withSupplementalPropertySets(store('G1'), 1, [{ name: 'Pset_WallCommon', properties: [] }]);
    assert.deepStrictEqual(sets.map((set) => set.name), ['Pset_WallCommon', 'AIM']);
    assert.strictEqual(withSupplementalPropertySets(store('G9'), 1, []).length, 0);
  });

  it('ignores other messages', () => {
    assert.strictEqual(handleAimProperties({ source: SOURCE, type: 'AIM_DERIVATIONS_LOAD', layer: {} }), false);
    assert.strictEqual(handleAimProperties({ source: 'other', type: 'AIM_PROPERTIES_LOAD', data: WIRE }), false);
  });
});
