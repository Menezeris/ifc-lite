/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The placement of a LiDAR scan (AIM D-339): two pairs of points in, one rigid placement out. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  modelPointAt, modelPointOnScene, parseScanPlacement, placeScanPoint, scanMatrix, scanPointAt, scanPointOnScene,
  type Point3, type ScanPlacement,
} from './scanPlacement.js';
import { solveScanPlacement } from './scanSolve.js';

const near = (actual: readonly number[], expected: readonly number[], tolerance = 1e-6) => {
  assert.equal(actual.length, expected.length);
  actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) <= tolerance, `[${actual.join(', ')}] is not [${expected.join(', ')}]`));
};
const xyz = (p: { x: number; y: number; z: number }) => [p.x, p.y, p.z];

/** Known placement: 23 degrees and a move; the scan points are the model points taken back through it. */
const angle = (23 * Math.PI) / 180;
const move: Point3 = [-5.876, 5.653, 1.4];
const model: [Point3, Point3] = [[0, 0, 0.1], [12, 0, 0.1]];
function inScan(p: Point3): Point3 {
  const x = p[0] - move[0], y = p[1] - move[1];
  return [x * Math.cos(angle) + y * Math.sin(angle), -x * Math.sin(angle) + y * Math.cos(angle), p[2] - move[2]];
}
const scan = model.map(inScan) as [Point3, Point3];
/** The same points in a file with Y up: (x, z, -y). */
const yUp = scan.map((p): Point3 => [p[0], p[2], -p[1]]) as [Point3, Point3];

const solve = (...args: Parameters<typeof solveScanPlacement>): ScanPlacement => {
  const solved = solveScanPlacement(...args);
  assert.ok(solved.ok);
  return solved.placement;
};

describe('solveScanPlacement', () => {
  it('finds the rotation and the move of a scan', () => {
    const placement = solve('z', scan, model);
    near([placement.rotation, ...placement.translation, placement.error ?? NaN], [angle, ...move, 0]);
    near(placeScanPoint(placement, inScan([12, 10, 2.6])), [12, 10, 2.6]);
  });

  it('finds the same for a file with the Y axis up', () => {
    const placement = solve('y', yUp, model);
    near([placement.rotation, ...placement.translation], [angle, ...move]);
  });

  it('splits what is left over between both points and says how much it is', () => {
    const longer: [Point3, Point3] = [model[0], [12.1, 0, 0.1]];
    const solved = solveScanPlacement('z', scan, longer);
    assert.ok(solved.ok);
    near(placeScanPoint(solved.placement, scan[0]), [0.05, 0, 0.1]);
    near(placeScanPoint(solved.placement, scan[1]), [12.05, 0, 0.1]);
    near([solved.placement.error ?? NaN, solved.lengths.scan, solved.lengths.model], [0.05, 12, 12.1]);
  });

  it('refuses two points above each other', () => {
    assert.deepEqual(solveScanPlacement('z', [[1, 1, 0], [1, 1, 2]], model), { ok: false, reason: 'moving-pair-degenerate' });
    assert.deepEqual(solveScanPlacement('z', scan, [[1, 1, 0], [1, 1, 2]]), { ok: false, reason: 'reference-pair-degenerate' });
  });
});

describe('scene coordinates', () => {
  const offset = { x: 100, y: 3, z: -40 };

  for (const [up, file] of [['z', scan], ['y', yUp]] as const) {
    it(`draws a file with ${up} up on the model point, whatever the decode origin and the frame are`, () => {
      const placement = solve(up, file, model);
      for (const origin of [[0, 0, 0], [500, -200, 7]] as Point3[]) {
        const drawn = scanPointOnScene(scanMatrix(placement, origin, offset), origin, file[1]);
        near(xyz(drawn), xyz(modelPointOnScene(model[1], offset)));
      }
    });
  }

  it('reads a picked point back as the file point', () => {
    const origin: Point3 = [500, -200, 7];
    const matrix = scanMatrix(solve('y', yUp, model), origin, offset);
    near(scanPointAt(matrix, origin, scanPointOnScene(matrix, origin, [501.5, -198, 9.25])), [501.5, -198, 9.25]);
    near(modelPointAt(modelPointOnScene([12, 10, 2.6], offset), offset), [12, 10, 2.6]);
  });
});

describe('parseScanPlacement', () => {
  it('takes what the host stores and nothing broken', () => {
    const stored = { v: 1, up: 'y', rotation: 0.4, translation: [1, 2, 3], error: 0.02 };
    assert.deepEqual(parseScanPlacement({ ...stored, set_by: 'x' }), stored);
    for (const broken of [null, 'x', { ...stored, v: 2 }, { ...stored, up: 'x' }, { ...stored, translation: [1, 2] }, { ...stored, rotation: Infinity }]) {
      assert.equal(parseScanPlacement(broken), null);
    }
  });
});
