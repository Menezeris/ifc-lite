/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { IfcTypeEnum } from '@ifc-lite/data';
import type { ListDefinition } from '@ifc-lite/lists';
import { registerListsOf, type RegisterDefinition, type RegisterListsState } from './aimRegisterList.js';

const GUIDS: Record<number, string> = { 1: '0000000000000000000001', 2: '0000000000000000000002' };
const model = {
  id: 'm1', name: 'ASR.ifc', loadedAt: 1,
  ifcDataStore: { entities: { getGlobalId: (id: number) => GUIDS[id] ?? '' } },
  // The render frame is shifted: 10 m along X, 5 m up, and 100 m along the Y of the file.
  geometryResult: { coordinateInfo: { originShift: { x: 10, y: 5, z: 0 }, wasmRtcOffset: { x: 0, y: 100, z: 0 } } },
};
const TAG_RULE = { kind: 'modelTag', op: 'hasAny', tagIds: ['t1'] };
const lens = (id: string, name: string, more: object = {}) => ({
  id, name,
  rules: [
    { id: 'r1', name: 'Shell', enabled: true, groups: [{ combinator: 'AND', rules: [TAG_RULE] }] },
    { id: 'r2', name: 'Off', enabled: false, groups: [] },
    { id: 'r3', name: 'Old', enabled: true, unreadableLegacy: { criteria: {}, reason: '' } },
  ],
  ...more,
});

function state(more: object = {}): RegisterListsState {
  return {
    models: new Map([['m1', model]]),
    mutationViews: new Map(),
    modelTags: new Map([['t1', { id: 't1', name: 'Steel', color: '#112233' }], ['t2', { id: 't2', name: 'Unused' }]]),
    modelTagAssignments: new Map([['m1', new Set(['t1'])]]),
    savedLenses: [lens('l1', 'Stages'), lens('ready', 'By class', { builtin: true })],
    zoneSets: [
      {
        id: 'z1', name: 'Parts', visible: true, createdAt: 0, updatedAt: 0,
        zones: [{ id: 'a', name: 'East', center: [2, 1, -3], size: [4, 2, 2], rotationY: Math.PI / 2, color: [1, 0.5, 0] }],
      },
      { id: 'z2', name: 'Empty', visible: true, zones: [], createdAt: 0, updatedAt: 0 },
    ],
    geometryResult: null,
    ...more,
  } as unknown as RegisterListsState;
}

const list = (more: object = {}): ListDefinition => ({
  id: 'x', name: 'Doors', createdAt: 0, updatedAt: 0, entityTypes: [IfcTypeEnum.IfcDoor, IfcTypeEnum.IfcDoor], groups: [],
  columns: [{ id: 'a', source: 'property', psetName: '/^Pset_/', propertyName: 'FireRating' }],
  ...more,
}) as unknown as ListDefinition;

describe('the lists of the viewer for the register (AIM D-424)', () => {
  it('keeps the conditions, columns, order, levels and sums of a list and names its classes once', () => {
    const groups = [{ combinator: 'AND', rules: [{ kind: 'name', op: 'contains', value: 'D' }] }];
    const { lists, definitions } = registerListsOf([list({
      groups, sortBy: { columnId: 'a', direction: 'desc' }, grouping: { columnId: 'a', columnIds: ['a', 'b'], sumColumnIds: ['c'] },
      modelTagScope: { op: 'hasNone', tagIds: ['t2'] }, unreadableConditions: [{}],
    })], state(), false);
    assert.deepEqual(lists, [{
      name: 'Doors', classes: ['IfcDoor'], groups, models: { op: 'hasNone', tagIds: ['t2'] }, unreadable: 1,
      columns: [{ id: 'a', source: 'property', set: '/^Pset_/', name: 'FireRating' }],
      sort: { id: 'a', dir: 'desc' }, by: ['a', 'b'], sums: ['c'],
    }]);
    assert.deepEqual(definitions, [{ kind: 'model_tag', id: 't2', name: 'Unused', models: [] }]);
  });

  it('sends the elements a list was made for by GlobalId, and says when they cannot be told', () => {
    const picked = registerListsOf([list({ expressIdsByModel: { m1: [2, 1] } })], state(), false).lists[0];
    assert.deepEqual(picked.guids, [GUIDS[2], GUIDS[1]]);
    assert.deepEqual(picked.classes, []);
    const lost = registerListsOf([list({ expressIdsByModel: { gone: [2] } })], state(), false).lists[0];
    assert.equal(lost.guids, undefined);
    assert.equal(lost.unreadable, 1);
  });

  it('sends the groups a list names with the tag a group reads, without rules switched off or unreadable', () => {
    const { definitions } = registerListsOf([list({ columns: [{ id: 'g', source: 'customGrouping', propertyName: 'Stages' }] })], state(), false);
    assert.deepEqual(definitions, [
      { kind: 'grouping', id: 'l1', name: 'Stages', members: [{ name: 'Shell', groups: [{ combinator: 'AND', rules: [TAG_RULE] }] }] },
      { kind: 'model_tag', id: 't1', name: 'Steel', color: '#112233', models: ['ASR.ifc'] },
    ]);
  });

  it('leaves out a group made for elements of a model that is not loaded', () => {
    const capturedScope = { version: 1, mode: 'selected', capturedAt: 0, sources: [{ sourceFingerprint: 'f', sourceContentHash: 'a'.repeat(64), members: [{ expressId: 1 }] }] };
    const { definitions } = registerListsOf([], state({ savedLenses: [lens('l1', 'Stages', { capturedScope })] }), true);
    assert.deepEqual(definitions.map((item) => item.id), ['t1', 't2', 'z1']);
  });

  it('sends every group, tag and zone made here with all the lists, zones in the axes of the file', () => {
    const { definitions } = registerListsOf([], state(), true);
    assert.deepEqual(definitions.map((item) => item.id), ['l1', 't1', 't2', 'z1']);
    const zone = (definitions[3] as Extract<RegisterDefinition, { kind: 'zone_set' }>).zones[0];
    assert.equal(zone.color, '#ff8000');
    assert.equal(zone.bottom, 5);
    assert.equal(zone.top, 7);
    // 4 m by 2 m turned by a right angle, so 2 m along X and 4 m along Y around (12, 103).
    const xs = zone.footprint.map(([x]) => Math.round(x * 1e6) / 1e6);
    const ys = zone.footprint.map(([, y]) => Math.round(y * 1e6) / 1e6);
    assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [11, 13, 101, 105]);
  });
});
