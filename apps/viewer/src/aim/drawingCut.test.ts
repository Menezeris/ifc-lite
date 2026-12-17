/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { calibratedStorey, drawingCutPosition, DRAWING_CUT_HEIGHT_M } from './drawingCut.js';
import { percentToWorld } from '@/lib/section/section-distance';

describe('cut by drawing: 1 m above the calibrated storey (Samuel 16 Dec)', () => {
  const range = { min: -2, max: 18 };

  it('the cut sits exactly 1 m above the floor of the storey', () => {
    assert.equal(DRAWING_CUT_HEIGHT_M, 1);
    const position = drawingCutPosition(3.5, range);
    assert.ok(Math.abs(percentToWorld(position, range) - 4.5) < 1e-9);
  });

  it('the top storey keeps its cut above the model top unclamped, a floor outside the model is clamped', () => {
    assert.ok(drawingCutPosition(17.5, range) > 100);
    assert.equal(drawingCutPosition(40, range), 100);
  });

  it('only a placed plan drawing with a known storey has a cut', () => {
    const storeys = [{ guid: 's1', name: '1NP' }, { guid: 's4', name: '4NP' }];
    assert.equal(calibratedStorey({ storeyGuid: 's4' }, storeys)?.name, '4NP');
    assert.equal(calibratedStorey({ storeyGuid: 's4', plane: {} }, storeys), null, 'a section drawing is no plan');
    assert.equal(calibratedStorey({ storeyGuid: 'x' }, storeys), null);
    assert.equal(calibratedStorey(null, storeys), null);
  });
});
