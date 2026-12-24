/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pt } from './digitizePlan.js';
import { addCorner, crossesItself, moveSide, removeCorner, ringArea, sameRing, squared, tidy } from './roomOutline.js';
import { fitCorner, fitSide } from './roomOutlineFit.js';
import { parseSheetPlace, regionAround, roomThere } from './sheetPlace.js';

const SQUARE: Pt[] = [[0, 0], [100, 0], [100, 60], [0, 60]];

describe('the outline of a room (AIM D-321)', () => {
  it('moves a side with its neighbours, whichever way the ring runs', () => {
    assert.deepEqual(moveSide(SQUARE, 1, 10), [[0, 0], [90, 0], [90, 60], [0, 60]]);
    const back = [...SQUARE].reverse();
    assert.equal(ringArea(moveSide(back, 0, 10)), 100 * 50);
    assert.deepEqual(moveSide([[0, 0], [100, 0], [80, 60], [0, 60]], 0, 30)[1], [90, 30]); // along the slanted side
  });

  it('makes a niche of two new corners and a drag', () => {
    const one = addCorner(SQUARE, 0, [40, 3])!;
    const two = addCorner(one, 1, [60, -2])!;
    assert.deepEqual(two.slice(0, 4), [[0, 0], [40, 0], [60, 0], [100, 0]]);
    const niche = moveSide(two, 1, -10);
    assert.deepEqual(niche.slice(0, 6), [[0, 0], [40, 0], [40, -10], [60, -10], [60, 0], [100, 0]]);
    assert.equal(ringArea(niche), 6000 + 200);
  });

  it('keeps a room a room', () => {
    assert.equal(removeCorner([[0, 0], [1, 0], [0, 1]], 0), null);
    assert.equal(crossesItself(SQUARE), false);
    assert.equal(crossesItself([[0, 0], [100, 60], [100, 0], [0, 60]]), true);
    assert.equal(tidy([[0, 0], [0, 0], [100, 0], [100, 60]]).length, 3);
    assert.deepEqual(squared(SQUARE, 1, [97, 2], 4), [100, 0]);
    assert.deepEqual(squared(SQUARE, 1, [80, 2], 4), [80, 0]);
    assert.equal(sameRing(SQUARE, SQUARE.map(([x, y]): Pt => [x + 0.01, y])), true);
  });

  it('lays a side and a corner on the faces of the walls', () => {
    const [width, height] = [240, 160];
    const ink = new Uint8Array(width * height);
    // walls 8 px thick around the room 20..200 x 20..120 px
    for (let y = 12; y < 128; y += 1) for (let x = 12; x < 208; x += 1) if (x < 20 || x >= 200 || y < 20 || y >= 120) ink[y * width + x] = 255;
    const raster = { ink, width, height };
    const box: [number, number, number, number] = [0, 0, 120, 80]; // 2 px in a point
    const ring: Pt[] = [[12, 22], [100, 20], [100, 70], [12, 70]];
    assert.ok(Math.abs(fitSide(raster, box, ring, 3, 4)! + 2) < 0.4); // out of the room by 2 points
    const at = fitCorner(raster, box, [[12, 22], [100, 22], [100, 70], [12, 70]], 0, 4);
    assert.ok(Math.hypot(at[0] - 10, at[1] - 20) < 0.6, String(at));
    assert.equal(fitSide(raster, box, [[40, 30], [60, 30], [60, 50], [40, 50]], 0, 4), null);
  });
});

describe('a drawing opened at a place', () => {
  it('chooses the room there where it lies now', () => {
    const far: Pt[] = SQUARE.map(([x, y]) => [x + 500, y]);
    const layers = {
      candidates: [{ id: 'c1', page: 1, kind: 'room', outline_pt: SQUARE, label: '1.01', long_name: null, ifc_type: null, confidence: 1, state: 'proposed', node_id: 'n1' }],
      nodes: [{ id: 'n1', object_type: 'space', name: '1.01', plan: { page: 1, outline_pt: far } }, { id: 'n2', object_type: 'space', name: '1.02', plan: { page: 1, outline_pt: SQUARE } }],
      findings: [],
    } as never;
    assert.deepEqual(roomThere({ layers }, 1, [550, 30])?.pick, { selected: 'c1' });
    assert.deepEqual(roomThere({ layers }, 1, [50, 30])?.pick, { selectedNode: 'n2' });
    assert.equal(roomThere({ layers }, 2, [50, 30]), null);
  });

  it('shows the part of the page around it and takes only what it knows', () => {
    const r = regionAround([[0, 0], [100, 0], [100, 60]], [1000, 500]);
    assert.ok(r.x === 0 && Math.abs(r.y + r.h - 1) < 1e-9 && r.w > 0.2 && r.h > 0.2);
    assert.deepEqual(parseSheetPlace({ at: [1, 2], edit: 'walls' }), { at: [1, 2], edit: 'walls' });
    assert.deepEqual(parseSheetPlace({ at: ['1', 2], edit: 'x' }), null);
  });
});
