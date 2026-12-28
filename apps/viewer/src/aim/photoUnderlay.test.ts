/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { plansForPhoto, storeyBelow } from './photoUnderlay.js';

const storey = (guid: string, elevation: number) => ({ key: guid, guid, name: guid, elevation });
const plan = (id: string, storeyGuid: string) => ({ id, name: id, placement: { storeyGuid } });
const STOREYS = [storey('roof', 6), storey('ground', 0), storey('first', 3)];

describe('floor plan under a 360 photo (AIM D-371)', () => {
  it('takes the storey under the eye, also for a photo on the floor and below all storeys', () => {
    assert.equal(storeyBelow(STOREYS, 1.6)?.guid, 'ground');
    assert.equal(storeyBelow(STOREYS, 4.6)?.guid, 'first');
    assert.equal(storeyBelow(STOREYS, 2.9)?.guid, 'first');
    assert.equal(storeyBelow(STOREYS, -5)?.guid, 'ground');
    assert.equal(storeyBelow([], 1), null);
  });

  it('offers the plans of that storey first and leaves out sections and drawings without a place', () => {
    const section = { id: 'cut', name: 'cut', placement: { storeyGuid: 'first', plane: {} } };
    const loose = { id: 'loose', name: 'loose', placement: null };
    const { here, groups } = plansForPhoto([plan('g', 'ground'), plan('f2', 'first'), plan('r', 'roof'), plan('f1', 'first'), section, loose], STOREYS, 4.6);
    assert.deepEqual(here.map((d) => d.id), ['f1', 'f2']);
    assert.deepEqual(groups.map((g) => g.key), ['first', 'roof', 'ground']);
  });

  it('finds the plan calibrated on the same floor of another model', () => {
    const { here } = plansForPhoto([plan('g', 'ground')], [storey('ground-vent', 0.05), ...STOREYS], 1.6);
    assert.deepEqual(here.map((d) => d.id), ['g']);
  });

  it('puts no plan forward when the storey has none or the photo has no place', () => {
    assert.deepEqual(plansForPhoto([plan('g', 'ground')], STOREYS, 4.6).here, []);
    const free = plansForPhoto([plan('g', 'ground')], STOREYS, null);
    assert.deepEqual(free.here, []);
    assert.equal(free.groups.length, 1);
  });
});
