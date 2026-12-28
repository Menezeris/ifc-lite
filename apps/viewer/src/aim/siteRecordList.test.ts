/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { kindsOf, readSiteRecords, recordsByStorey, type SiteRecord } from './siteRecordList.js';

const record = (id: string, extra: Partial<SiteRecord> = {}): SiteRecord => ({ id, kind: 'photo', personal: false, aligned: false, beside: false, ...extra });

describe('the list of records from site (AIM D-448)', () => {
  it('takes only what is a record from the host', () => {
    assert.deepEqual(readSiteRecords(undefined), []);
    const [one, ...rest] = readSiteRecords([
      { id: 'a', kind: 'pano360', room: '1.10', aligned: 'yes', world: { x: 1, y: 'b', z: 2 }, level: 'x' },
      { kind: 'photo', room: 'x' }, { id: 'b', kind: 'video' }, null,
    ]);
    assert.equal(rest.length, 0);
    assert.deepEqual([one.id, one.kind, one.room, one.aligned, one.world, one.level], ['a', 'pano360', '1.10', false, undefined, undefined]);
  });

  it('counts the kinds it has', () => {
    assert.deepEqual(kindsOf([record('a'), record('b', { kind: 'note' }), record('c')]), [{ kind: 'photo', count: 2 }, { kind: 'note', count: 1 }]);
  });

  it('puts every record on its storey, then those of a closed model, those without a place last', () => {
    const storeys = [{ name: '2NP', elevation: 3 }, { name: '1NP', elevation: 0 }];
    const heights: Record<string, number | null> = { none: null, closed: null, up: 4.6, down: 1.5, floor: 2.9 };
    const list = Object.keys(heights).map((id) => record(id, id === 'none' ? {} : { anchorGuid: 'g' }));
    const groups = recordsByStorey(list, storeys, (r) => heights[r.id]);
    assert.deepEqual(groups.map((g) => [typeof g.storey === 'string' ? g.storey : g.storey.name, g.items.map((r) => r.id)]),
      [['1NP', ['down']], ['2NP', ['up', 'floor']], ['unloaded', ['closed']], ['unplaced', ['none']]]);
  });

  it('goes by rooms on a storey, in a room from the newest, without a room last', () => {
    const list = [
      record('hall', {}), record('ten', { room: '1.10' }),
      record('old', { room: '1.2', takenAt: '2026-12-01T08:00:00Z' }), record('new', { room: '1.2', takenAt: '2026-12-20T08:00:00Z' }),
    ];
    const [group] = recordsByStorey(list, [{ elevation: 0 }], () => 1);
    assert.deepEqual(group.items.map((r) => r.id), ['new', 'old', 'ten', 'hall']);
  });
});
