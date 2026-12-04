/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { aimValueGroups, formatAimValue, type AimValueWire } from './aimValueRows.js';

const owner: AimValueWire = {
  pset: 'Pset_Warranty', property: 'WarrantyPeriod', value: 'P2Y', origin: 'owner',
  source: 'zadal(a) FM, platí od 2026-12-01', ref: 'r1', note: 'Z faktúry',
};
const live: AimValueWire = {
  pset: 'Assetin_WarrantyStatus', property: 'DaysLeft', value: 87, origin: 'live',
  source: 'živá funkcia záruka, 2026-12-04', ref: 'warranty',
};

describe('aimValueGroups (AIM D-247)', () => {
  it('groups rows by pset in host order and keeps the origin and the source', () => {
    const endLive: AimValueWire = { ...live, pset: 'Pset_Warranty', property: 'WarrantyEndDate', value: '2027-03-01' };
    const groups = aimValueGroups([owner, endLive, live]);
    assert.deepEqual(groups.map((g) => g.pset), ['Pset_Warranty', 'Assetin_WarrantyStatus']);
    assert.deepEqual(groups[0].rows.map((r) => r.origin), ['owner', 'live']);
    assert.equal(groups[0].rows[0].title, 'zadal(a) FM, platí od 2026-12-01 (Z faktúry)');
    assert.equal(groups[1].rows[0].value, '87');
  });

  it('drops rows with an unknown origin or no property and answers nothing without values', () => {
    const bad = { ...owner, origin: 'file' } as unknown as AimValueWire;
    assert.deepEqual(aimValueGroups([bad, { ...live, property: '' }]), []);
    assert.deepEqual(aimValueGroups(undefined), []);
  });

  it('formats booleans and missing values in Slovak', () => {
    assert.equal(formatAimValue(true), 'áno');
    assert.equal(formatAimValue(null), '-');
  });
});
