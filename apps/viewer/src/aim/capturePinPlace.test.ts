/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert';

import { pinsInScene, type PlacedPin } from './capturePinPlace.js';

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
