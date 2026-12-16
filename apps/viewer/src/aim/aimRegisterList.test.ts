/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { IfcTypeEnum } from '@ifc-lite/data';
import type { ListDefinition } from '@ifc-lite/lists';
import { registerListOf } from './aimRegisterList.js';

describe('a list for the register (AIM D-291 point 15)', () => {
  it('keeps the rule groups, names the scope classes and takes property and quantity columns', () => {
    const groups = [{ combinator: 'AND', rules: [{ kind: 'property', setName: 'Pset_DoorCommon', propertyName: 'FireRating', op: 'exists' }] }];
    const def = {
      id: 'l1', name: 'Dvere EI', createdAt: 0, updatedAt: 0,
      entityTypes: [IfcTypeEnum.IfcDoor, IfcTypeEnum.IfcDoor],
      groups,
      columns: [
        { id: 'a', source: 'attribute', propertyName: 'Name' },
        { id: 'b', source: 'property', psetName: 'Pset_DoorCommon', propertyName: 'FireRating' },
        { id: 'c', source: 'quantity', psetName: 'Qto_DoorBaseQuantities', propertyName: 'Area' },
        { id: 'd', source: 'property', propertyName: 'NoSet' },
      ],
    } as unknown as ListDefinition;
    const list = registerListOf(def);
    assert.equal(list.name, 'Dvere EI');
    assert.deepEqual(list.classes, ['IfcDoor']);
    assert.deepEqual(list.groups, groups);
    assert.deepEqual(list.columns, [
      { pset: 'Pset_DoorCommon', name: 'FireRating' },
      { pset: 'Qto_DoorBaseQuantities', name: 'Area' },
    ]);
  });
});
