/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert';

import { pinTone } from './capturePinLook.js';
import { besideOthers, pinsInScene, placePins, type PlacedPin } from './capturePinPlace.js';

const model = (guids: Record<string, number>, visible = true) => ({
  visible,
  idOffset: 0,
  ifcDataStore: {
    entities: {
      getExpressIdByGlobalId: (g: string) => guids[g] ?? -1,
      getGlobalId: (id: number) => Object.keys(guids).find((g) => guids[g] === id) ?? '',
    },
  },
});

const pin = (id: string, anchorGuid?: string): PlacedPin =>
  ({ id, kind: 'photo', world: { x: 0, y: 0, z: 0 }, ...(anchorGuid ? { anchorGuid } : {}) }) as PlacedPin;

describe('pinsInScene (AIM D-276)', () => {
  const pins = [pin('room', 'R1'), pin('other', 'R2'), pin('free'), pin('hidden', 'H1')];

  it('bez izolácie a so všetkými modelmi viditeľnými ukáže všetky body', () => {
    const models = new Map([['a', model({ R1: 1, R2: 2 })], ['b', model({ H1: 1 })]]);
    assert.deepStrictEqual(pinsInScene(pins, models as never, null).map((p) => p.id), ['room', 'other', 'free', 'hidden']);
  });

  it('skrytý model skryje body ukotvené v ňom', () => {
    const models = new Map([['a', model({ R1: 1, R2: 2 })], ['b', model({ H1: 1 }, false)]]);
    assert.deepStrictEqual(pinsInScene(pins, models as never, null).map((p) => p.id), ['room', 'other', 'free']);
  });

  it('pri izolácii ostanú len body ukotvené k izolovaným prvkom', () => {
    const models = new Map([['a', model({ R1: 1, R2: 2 })]]);
    assert.deepStrictEqual(pinsInScene(pins, models as never, new Set([1])).map((p) => p.id), ['room']);
  });
});

describe('pins of one room (AIM D-362)', () => {
  const bounds = { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 3, z: 10 } };
  const middle = { x: 0.5, y: 1.5, z: 5 };

  it('the first pin stays in the middle, the others stand apart from it and from each other', () => {
    const spots = Array.from({ length: 9 }, (_, i) => besideOthers(middle, bounds, i));
    assert.deepStrictEqual(spots[0], middle);
    const places = new Set(spots.map((p) => `${p.x.toFixed(3)}:${p.z.toFixed(3)}`));
    assert.equal(places.size, 9);
  });

  it('a pin never leaves the room, however many there are', () => {
    for (let i = 0; i < 200; i += 1) {
      const p = besideOthers(middle, bounds, i);
      assert.ok(p.x > 0 && p.x < 1 && p.z > 0 && p.z < 10, `pin ${i}`);
    }
  });

  it('a private record and a note without a photo have colours of their own', () => {
    assert.equal(pinTone({ kind: 'photo' }, false), 'photo');
    assert.equal(pinTone({ kind: 'photo', note: true }, false), 'note');
    assert.equal(pinTone({ kind: 'photo', note: true, personal: true }, false), 'personal');
    assert.equal(pinTone({ kind: 'photo', personal: true }, true), 'selected');
  });
});

describe('a room no loaded model draws (AIM D-362)', () => {
  const note = (id: string, extra: object) => ({ id, kind: 'photo', anchorGuid: 'SCAN', ...extra }) as never;
  const models = new Map([['a', model({ R1: 1 })]]) as never;

  it('stands at eye height over the middle of its outline, in the frame of the scene', () => {
    const [placed] = placePins([note('n', { ifc: { x: 10, y: 20, z: 3 } })], models, { x: 1, y: 2, z: 3 });
    assert.deepStrictEqual(placed.world, { x: 9, y: 2.5, z: -23 });
  });

  it('keeps two notes of the room apart', () => {
    const ifc = { x: 0, y: 0, z: 0 };
    const [a, b] = placePins([note('a', { ifc }), note('b', { ifc })], models);
    assert.notDeepStrictEqual(a.world, b.world);
  });

  it('drops a note without an outline or with a broken one', () => {
    assert.deepStrictEqual(placePins([note('n', {}), note('m', { ifc: { x: 1, y: Number.NaN, z: 0 } })], models), []);
  });
});
