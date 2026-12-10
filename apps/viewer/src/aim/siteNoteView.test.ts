/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { CONE_LENGTH, pageHeading, viewOutline, viewerDirection } from './siteNoteGeometry.js';

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

describe('capture pin view (D-272)', () => {
  it('yaw 0 looks along IFC +Y, which is viewer -Z', () => {
    const d = viewerDirection(0);
    close(d.x, 0);
    close(d.z, -1);
  });

  it('yaw +90 degrees (counter-clockwise) looks along IFC -X', () => {
    const d = viewerDirection(Math.PI / 2);
    close(d.x, -1);
    close(d.z, 0);
  });

  it('a photo with a heading has a cone from its point, a photo without none, a panorama a ring', () => {
    const world = { x: 1, y: 2, z: 3 };
    const cone = viewOutline({ kind: 'photo', world, yaw: 0 });
    assert.equal(cone.length, 4);
    assert.deepEqual(cone[0], world);
    close(cone[2].z, 3 - CONE_LENGTH);
    assert.deepEqual(viewOutline({ kind: 'photo', world }), []);
    assert.equal(viewOutline({ kind: 'pano360', world }).length, 16);
  });

  it('on an unrotated plan page yaw 0 points up the page and yaw -90 degrees to the right', () => {
    const placement = { affine: [1, 0, 0, 0, 1, 0] as never, pageSize: [100, 100] as [number, number], page: 1, storeyGuid: 'S', storeyZ: 0 };
    close(pageHeading(placement, { left: 50, top: 50 }, 0)!, -90);
    close(pageHeading(placement, { left: 50, top: 50 }, -Math.PI / 2)!, 0);
  });
});
