/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** A click on the floor plan means what is drawn there (AIM D-488): names of rooms, doors with their swing, lines. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Renderer } from '@ifc-lite/renderer';
import { pickFromPlan, type HitView } from './plan2dHit.js';
import { doorZones, hull } from './plan2dOpenings.js';
import type { PlanLine, PlanSheet } from './plan2dSheet.js';

const [WALL, DOOR, TABLE, FLOOR, BASIN, ROOM] = [1, 2, 3, 4, 5, 6];
const line = (id: number, x0: number, y0: number, x1: number, y1: number, kind?: PlanLine['kind']): PlanLine => ({ id, a: { x: x0, y: y0 }, b: { x: x1, y: y1 }, kind });
/** A door 1 m wide at the origin that opens into y > 0, hinge at x = 0. */
const swing = [line(DOOR, 0, 0, 0, 1, 'symbol'), line(DOOR, 0, 1, 0.7, 0.7, 'symbol'), line(DOOR, 0.7, 0.7, 1, 0, 'symbol')];
const sheet: PlanSheet = {
  polygons: [{ id: WALL, type: 'IfcWall', rings: [[{ x: -5, y: -0.3 }, { x: 0, y: -0.3 }, { x: 0, y: 0 }, { x: -5, y: 0 }]] }],
  lines: [...swing, line(WALL, 0, -0.3, 1, -0.3, 'opening'), line(TABLE, 3, 3, 4, 3)],
  cutLines: [], high: { frames: [], walls: [] }, doors: doorZones([], swing),
};

/** What a click at plan metres answers when the 3D below holds `under`; 100 px per metre. */
async function click(x: number, y: number, under: number | null, labels: HitView['labels'] = []): Promise<number | null> {
  const renderer = { pick: async () => (under === null ? null : { expressId: under }), pickRect: async () => new Set<number>() } as unknown as Renderer;
  const types = new Map([[FLOOR, 'IfcCovering'], [BASIN, 'IfcSanitaryTerminal']]);
  const back = pickFromPlan(renderer, () => ({ sheet, toScreen: [100, 0, 0, 100, 0, 0], cutY: 1, labels, typeOf: (id) => types.get(id) }));
  const hit = await renderer.pick(x * 100, y * 100);
  back();
  return hit?.expressId ?? null;
}

describe('a click on the floor plan', () => {
  it('on the name of a room means the room, beside it the floor', async () => {
    const labels = [{ id: ROOM, x0: 200, y0: 200, x1: 260, y1: 216 }];
    assert.equal(await click(2.3, 2.1, FLOOR, labels), ROOM);
    assert.equal(await click(2.3, 2.3, FLOOR, labels), FLOOR);
  });
  it('on the arc of a door and inside its swing means the door, not the floor', async () => {
    assert.equal(await click(0.36, 0.86, FLOOR), DOOR);
    assert.equal(await click(0.4, 0.4, FLOOR), DOOR);
    assert.equal(await click(0.4, 0.4, null), DOOR);
    assert.equal(await click(1.5, 1.5, FLOOR), FLOOR);
  });
  it('on a basin standing in the swing means the basin', async () => {
    assert.equal(await click(0.4, 0.4, BASIN), BASIN);
  });
  it('on a drawn line means its element, on the face of a wall across an opening not the wall', async () => {
    assert.equal(await click(3.5, 3.03, FLOOR), TABLE);
    assert.equal(await click(3.5, 3.1, FLOOR), FLOOR);
    assert.equal(await click(0.5, -0.3, FLOOR), FLOOR);
    assert.equal(await click(-1, -0.1, FLOOR), WALL);
  });
  it('the zone of a door is the smallest ring around its points', () => {
    assert.deepEqual(hull([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.5, y: 0.2 }, { x: 1, y: 1 }, { x: 0, y: 1 }]), [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]);
    assert.equal(hull([{ x: 0, y: 0 }, { x: 1, y: 0 }]), null);
  });
});
