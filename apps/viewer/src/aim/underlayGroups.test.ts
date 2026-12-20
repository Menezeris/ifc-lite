/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Podklady podľa podlažia (underlayGroups.ts): skupiny rozbaľovacieho zoznamu Podklady na karte AIM a filter
 * podlažia v paneli podkladov v AIM profile.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterUnderlays,
  groupUnderlaysByStorey,
  UNDERLAY_FILTER_ALL,
  UNDERLAY_FILTER_NONE,
  type UnderlayGroupInput,
  type UnderlayStoreyRef,
} from './underlayGroups';

const storeys: UnderlayStoreyRef[] = [
  { key: 'm:1', guid: 'S1', name: '1NP', elevation: 0 },
  { key: 'm:2', guid: 'S2', name: '2NP', elevation: 3.2 },
  { key: 'm:0', guid: 'S0', name: '1PP', elevation: -3 },
];
const plan = (id: string, name: string, storeyGuid: string): UnderlayGroupInput => ({ id, name, placement: { storeyGuid } });
const drawings: UnderlayGroupInput[] = [
  plan('a', 'Pôdorys 1NP - 10', 'S1'),
  plan('b', 'Pôdorys 1NP - 2', 'S1'),
  plan('c', 'Pôdorys 2NP', 'S2'),
  plan('d', 'Strecha', 'GONE'),
  { id: 'e', name: 'Rez A-A', placement: { storeyGuid: 'S1', plane: { kind: 'section' } } },
  { id: 'f', name: 'Výkres bez kalibrácie', placement: null },
];

describe('groupUnderlaysByStorey', () => {
  it('groups by the calibration storey, top storey first, then the other groups', () => {
    const groups = groupUnderlaysByStorey(drawings, storeys);
    assert.deepEqual(groups.map((g) => g.key), ['S2', 'S1', 'other-storey', 'sections', 'unplaced']);
    assert.equal(groups[0].storey?.name, '2NP');
  });

  it('sorts names inside a group with numbers in order', () => {
    const s1 = groupUnderlaysByStorey(drawings, storeys).find((g) => g.key === 'S1')!;
    assert.deepEqual(s1.items.map((d) => d.id), ['b', 'a']);
  });

  it('leaves out empty storeys and keeps one group for a storey in two models', () => {
    const twice = [...storeys, { key: 'n:1', guid: 'S1', name: '1NP', elevation: 0 }];
    const groups = groupUnderlaysByStorey([plan('a', 'x', 'S1')], twice);
    assert.deepEqual(groups.map((g) => g.key), ['S1']);
  });

  it('puts every drawing into the other-storey group when no model is loaded', () => {
    const groups = groupUnderlaysByStorey([plan('a', 'x', 'S1')], []);
    assert.deepEqual(groups.map((g) => g.kind), ['other-storey']);
  });
});

describe('filterUnderlays', () => {
  const ids = (list: UnderlayGroupInput[]) => list.map((d) => d.id).sort();

  it('all storeys shows everything', () => {
    assert.deepEqual(ids(filterUnderlays(drawings, UNDERLAY_FILTER_ALL, storeys)), ['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('a storey shows only its floor plans, not its sections', () => {
    assert.deepEqual(ids(filterUnderlays(drawings, 'm:1', storeys)), ['a', 'b']);
  });

  it('no storey shows sections, unplaced drawings and storeys outside the scene', () => {
    assert.deepEqual(ids(filterUnderlays(drawings, UNDERLAY_FILTER_NONE, storeys)), ['d', 'e', 'f']);
  });

  it('keeps the drawing being calibrated whatever the filter', () => {
    assert.deepEqual(ids(filterUnderlays(drawings, 'm:2', storeys, 'f')), ['c', 'f']);
  });

  it('an unknown storey key does not empty the list', () => {
    assert.equal(filterUnderlays(drawings, 'm:9', storeys).length, drawings.length);
  });
});
