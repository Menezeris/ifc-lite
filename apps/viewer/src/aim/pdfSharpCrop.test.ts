/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import { BASE_BEHIND_CROP_PX, BASE_MAX_PX, baseRasterCeiling, cropServes, visibleCrop } from './pdfSharpCrop.js';

const view = { left: 0, top: 0, right: 800, bottom: 600 };
/** An 8000 x 6000 page scrolled by (x, y). */
const page = (x: number, y: number, k = 1) => ({ left: -x, top: -y, right: -x + 8000 * k, bottom: -y + 6000 * k });

it('draws the view with a margin, inside the page', () => {
  assert.deepEqual(visibleCrop(page(2000, 1000), view, 1), { x0: 1600, y0: 700, x1: 3200, y1: 1900, width: 8000 });
  assert.deepEqual(visibleCrop(page(0, 0), view, 1), { x0: 0, y0: 0, x1: 1200, y1: 900, width: 8000 });
  assert.equal(visibleCrop(page(9000, 0), view, 1), null);
});

it('keeps the capped crop on the view and off the page edge', () => {
  const crop = visibleCrop(page(7200, 1000), view, 4, 0.5, 2000)!;
  assert.equal(crop.x1 - crop.x0, 500);
  assert.ok(crop.x0 >= 7200 && crop.x1 <= 8000);
});

it('a drawn crop serves small pans, not a pan out of its margin nor another zoom', () => {
  const drawn = visibleCrop(page(2000, 1000), view, 1);
  assert.equal(cropServes(drawn, page(2200, 1100), view, 1), true);
  assert.equal(cropServes(drawn, page(2390, 1000), view, 1), false);
  assert.equal(cropServes(drawn, page(2000, 1000, 1.1), view, 1), false);
  assert.equal(cropServes(null, page(2000, 1000), view, 1), false);
});

it('a page much larger than the view gets the smaller base raster', () => {
  assert.equal(baseRasterCeiling({ width: 8000, height: 6000 }, { width: 800, height: 600 }), BASE_BEHIND_CROP_PX);
  assert.equal(baseRasterCeiling({ width: 1000, height: 700 }, { width: 800, height: 600 }), BASE_MAX_PX);
  assert.equal(baseRasterCeiling({ width: 1000, height: 700 }, { width: 0, height: 0 }), BASE_MAX_PX);
});
