/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fitEdges, type Edge, type InkRaster } from './drawingFit.js';
import { metresPerPoint, parseSheetPage, toPage, toPlan, type Affine } from './sheetPlan.js';

/** White paper with black rectangles [x0, y0, x1, y1). */
function paper(...boxes: Array<[number, number, number, number]>): InkRaster {
  const [width, height] = [200, 100];
  const ink = new Uint8Array(width * height);
  for (const [x0, y0, x1, y1] of boxes) for (let y = y0; y < y1; y += 1) ink.fill(255, y * width + x0, y * width + x1);
  return { ink, width, height };
}
/** The two faces of a wall along x, `t` px thick, its axis at `y`. */
const faces = (y: number, t: number): Edge[] => [
  { a: [20, y - t / 2], b: [180, y - t / 2], out: [0, -1] },
  { a: [20, y + t / 2], b: [180, y + t / 2], out: [0, 1] },
];

describe('laying a wall on the lines of the drawing (AIM D-320)', () => {
  it('puts a wall between its two drawn lines', () => {
    const drawing = paper([0, 40, 200, 42], [0, 60, 200, 62]);
    const by = fitEdges(drawing, faces(46, 20), [0, 1], 12);
    assert.ok(by !== null && Math.abs(46 + by - 50.5) <= 1, `${by}`);
  });

  it('puts a wall on a filled one, though ink is everywhere inside', () => {
    const by = fitEdges(paper([0, 40, 200, 60]), faces(55, 20), [0, 1], 12);
    assert.ok(by !== null && Math.abs(55 + by - 49.5) <= 1, `${by}`);
  });

  it('stays where it is when no line is near or the lines are of another wall', () => {
    assert.equal(fitEdges(paper([0, 90, 200, 92]), faces(40, 20), [0, 1], 12), null);
    assert.equal(fitEdges(paper([95, 0, 97, 100]), faces(40, 20), [0, 1], 12), null);
  });

  it('puts one edge on a jamb', () => {
    const wall = paper([0, 40, 80, 60], [130, 40, 200, 60]);
    const by = fitEdges(wall, [{ a: [86, 41], b: [86, 59], out: [1, 0] }], [1, 0], 10);
    assert.ok(by !== null && Math.abs(86 + by - 79) <= 1.5, `${by}`);
  });
});

describe('the page of a drawing in the plan', () => {
  const m: Affine = [0.01, -0.02, 5, 0.02, 0.01, -3];
  it('goes to metres and back, also on a turned page', () => {
    const p = toPage(m, toPlan(m, [120, 340]));
    assert.ok(Math.hypot(p[0] - 120, p[1] - 340) < 1e-9);
    assert.ok(Math.abs(metresPerPoint(m) - Math.hypot(0.01, 0.02)) < 1e-12);
  });
  it('takes only a whole answer', () => {
    assert.deepEqual(parseSheetPage({ page: 1, affine: [...m] }), { page: 1, affine: [...m] });
    assert.equal(parseSheetPage({ page: 1, affine: [1, 0, 0] }), null);
    assert.equal(parseSheetPage({ page: 1, affine: [0, 0, 0, 0, 0, 0] }), null);
    assert.equal(parseSheetPage(null), null);
  });
});
