/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ringsAround } from './AimPhotoRings.js';
import { photoSteps } from './photoSteps.js';
import type { SiteRecord, SiteRecordGroup } from './siteRecordList.js';

const record = (id: string, extra: Partial<SiteRecord> = {}): SiteRecord => ({ id, kind: 'pano360', personal: false, aligned: true, beside: true, ...extra });
const GROUPS: SiteRecordGroup<{ elevation: number }>[] = [
  { storey: { elevation: 0 }, items: [
    record('hall-new', { place: 'hall', takenAt: '2026-12-20T08:00:00Z' }),
    record('hall-plain', { place: 'hall', kind: 'photo', takenAt: '2026-12-10T08:00:00Z' }),
    record('hall-old', { place: 'hall', takenAt: '2026-11-28T08:00:00Z' }),
    record('note', { kind: 'note' }),
    record('door', { kind: 'photo' }),
  ] },
  { storey: { elevation: 3 }, items: [record('kitchen')] },
  { storey: 'unloaded', items: [record('other-house')] },
  { storey: 'unplaced', items: [record('nowhere')] },
];
const ids = (list: SiteRecord[]) => list.map((r) => r.id);

describe('the way from photo to photo (AIM D-452)', () => {
  it('goes through the dates of the place, the oldest first, and through the places in the order of the list', () => {
    const steps = photoSteps(GROUPS, 'hall-old', false)!;
    assert.deepEqual([ids(steps.dates), steps.date], [['hall-old', 'hall-plain', 'hall-new'], 0]);
    assert.deepEqual([ids(steps.places.map((p) => p.record)), steps.place], [['hall-new', 'door', 'kitchen', 'other-house'], 0]);
  });

  it('beside the model offers only 360 photos an open model can show', () => {
    const steps = photoSteps(GROUPS, 'kitchen', true)!;
    assert.deepEqual([ids(steps.places.map((p) => p.record)), steps.place], [['hall-new', 'kitchen'], 1]);
    assert.deepEqual(ids(photoSteps(GROUPS, 'hall-new', true)!.dates), ['hall-old', 'hall-new']);
  });

  it('keeps the open photo among the places also where nobody knows its place, and has no way from a note', () => {
    const steps = photoSteps(GROUPS, 'nowhere', false)!;
    assert.deepEqual([ids(steps.places.map((p) => p.record)), steps.place], [['hall-new', 'door', 'kitchen', 'other-house', 'nowhere'], 4]);
    assert.equal(photoSteps(GROUPS, 'note', false), null);
    assert.equal(photoSteps(GROUPS, 'gone', false), null);
  });
});

describe('rings on the floor (AIM D-452)', () => {
  const eye = { x: 0, y: 1.6, z: 0 };
  const at = (id: string, x: number, y: number, extra: Partial<SiteRecord> = {}) => ({ key: id, record: record(id, { world: { x, y, z: 0 }, ...extra }) });
  const room = { min: { x: 8, y: 0.1, z: -2 }, max: { x: 12, y: 3, z: 2 } };

  it('draws the other places of the storey, the nearest first, on the floor of their room', () => {
    const places = [at('here', 0, 1.6), at('far', 9, 1.7, { anchorGuid: 'room' }), at('near', 4, 1.6), at('above', 3, 4.8), at('miles', 60, 1.6), at('same-spot', 0.2, 1.6)];
    const rings = ringsAround(eye, { places, place: 0 }, (guid) => (guid === 'room' ? room : null));
    assert.deepEqual(rings.map((r) => [r.record.id, r.distance]), [['near', 4], ['far', 9]]);
    assert.ok(Math.abs(rings[0].floor.y - 0.1) < 1e-9);
    assert.equal(rings[1].floor.y, 0.1);
  });

  it('puts a photo without a point in the middle of its room, and none where the room is in no model', () => {
    const places = [at('here', 0, 1.6), { key: 'r', record: record('r', { anchorGuid: 'room' }) }, { key: 'x', record: record('x', { anchorGuid: 'gone' }) }];
    const rings = ringsAround(eye, { places, place: 0 }, (guid) => (guid === 'room' ? room : null));
    assert.deepEqual(rings.map((r) => [r.record.id, r.floor]), [['r', { x: 10, y: 0.1, z: 0 }]]);
  });

  it('keeps only the six nearest ones, so the view stays clear', () => {
    const places = [at('here', 0, 1.6), ...Array.from({ length: 9 }, (_, i) => at(`p${i}`, 20 - i, 1.6))];
    assert.deepEqual(ringsAround(eye, { places, place: 0 }, () => null).map((r) => r.distance), [12, 13, 14, 15, 16, 17]);
  });
});
