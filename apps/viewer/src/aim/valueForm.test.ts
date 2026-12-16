/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { changedValues, coerceValue, missingRequired, parseValueForm } from './valueForm.js';

const FORM = {
  node: { name: '2.05 Kancelária', ifc_type: 'IfcSpace' },
  form: [
    { pset: 'Pset_SpaceCommon', name: 'Reference', cardinality: 'optional', data_type: 'IFCIDENTIFIER', value: '2.05', trace: { source: 'drawing', state: 'confirmed' } },
    { pset: 'Pset_SpaceCommon', name: 'NetPlannedArea', cardinality: 'required', data_type: 'IFCAREAMEASURE', value: null, trace: { raw: 'veľa', source: 'manual', state: 'proposed', reason: 'not a number' } },
    { pset: 'Pset_X', name: 'Hidden', cardinality: 'prohibited' },
    { pset: 'Pset_X', name: 'Use', cardinality: 'required', allowed: ['office', 'storage'], value: 'office' },
  ],
};

describe('valueForm (AIM D-292 F3)', () => {
  it('reads the form, required first, prohibited left out, with the reason of a refused value', () => {
    const f = parseValueForm(FORM)!;
    assert.equal(f.name, '2.05 Kancelária');
    assert.deepEqual(f.rows.map((r) => r.key), ['Pset_SpaceCommon.NetPlannedArea', 'Pset_X.Use', 'Pset_SpaceCommon.Reference']);
    assert.equal(f.rows[0].reason, 'not a number');
    assert.equal(f.rows[0].value, '');
    assert.deepEqual(f.rows[1].allowed, ['office', 'storage']);
    assert.equal(missingRequired(f.rows), 1);
    assert.equal(parseValueForm({ nope: 1 }), null);
    assert.equal(parseValueForm({ form: [] }, f)?.name, '2.05 Kancelária');
  });

  it('turns typed text into the data type: number with a decimal comma, yes and no', () => {
    assert.equal(coerceValue({ dataType: 'IFCAREAMEASURE' }, ' 12,5 '), 12.5);
    assert.equal(coerceValue({ dataType: 'IFCBOOLEAN' }, 'áno'), true);
    assert.equal(coerceValue({ dataType: 'IFCLOGICAL' }, 'nie'), false);
    assert.equal(coerceValue({ dataType: 'IFCLABEL' }, '0'), '0');
    assert.equal(coerceValue({ dataType: null }, '  '), null);
  });

  it('sends only the values the person changed', () => {
    const f = parseValueForm(FORM)!;
    assert.deepEqual(changedValues(f.rows, { 'Pset_SpaceCommon.NetPlannedArea': '18,2', 'Pset_X.Use': 'office', 'Pset_SpaceCommon.Reference': '' }), [
      { pset: 'Pset_SpaceCommon', name: 'NetPlannedArea', value: 18.2 },
    ]);
  });
});
