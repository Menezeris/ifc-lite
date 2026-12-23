/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { croppedCorners, regionPixels, wholeSheet } from './underlayCrop.js';

describe('a placement keeps only its part of the page on the GPU (AIM D-303)', () => {
  it('the region in pixels stays inside the raster', () => {
    assert.deepEqual(regionPixels({ x: 0.5, y: 0, w: 0.5, h: 0.25 }, 4096, 2896), [2048, 0, 2048, 724]);
    assert.deepEqual(regionPixels({ x: 0.9999, y: 0.9999, w: 0.0001, h: 0.0001 }, 100, 100), [99, 99, 1, 1]);
    // both the start and the size round up: together they would reach one pixel past the edge
    assert.deepEqual(regionPixels({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, 101, 101), [51, 51, 50, 50]);
  });

  it('the quad is the region and the texture is used whole', () => {
    const corners = croppedCorners({
      version: 1, storeyGuid: 'G', storeyZ: 0, page: 1, pageSize: [100, 100], affine: [1, 0, 0, 0, 1, 0], calibration: [], opacity: 1,
      visible: true, discipline: null, calibratedAt: null, region: { x: 0.5, y: 0, w: 0.5, h: 0.5 },
    }, { x: 0, y: 0, z: 0 });
    assert.deepEqual([corners.tl.x, corners.br.x], [50, 100]);
    assert.equal('uv' in corners, false);
  });
});

describe('the whole sheet in 3D (Samuel 23 Dec)', () => {
  it('drops the stored region for the display only', () => {
    const cut = { page: 1, region: { x: 0.1, y: 0.2, w: 0.5, h: 0.4 } };
    assert.deepEqual(wholeSheet(cut), { page: 1, region: null });
    assert.deepEqual(cut.region, { x: 0.1, y: 0.2, w: 0.5, h: 0.4 });
    const whole: { page: number; region?: null } = { page: 1 };
    assert.equal(wholeSheet(whole), whole);
  });

  it('a section and a further floor plan of the sheet keep their region (4NP sheet near the ground)', () => {
    const region = { x: 0, y: 0.6, w: 1, h: 0.4 };
    const section = { page: 1, region, plane: { origin: [0, 0, 0] } };
    assert.equal(wholeSheet(section), section);
    const roof = { page: 1, region };
    assert.equal(wholeSheet(roof, true), roof);
    assert.deepEqual(wholeSheet(roof), { page: 1, region: null });
  });
});
