/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The host's placement of a scan in the point cloud registry (AIM D-345, the AIM-FORK blocks of the registry). */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
  applyPointCloudAlignmentToggle, hostPlacedCloud, realignRegisteredPointClouds, reframeRegisteredPointClouds,
  registerPointCloudAlignment, retargetPointCloudDecodeOrigin, setHostScanPlacement, unregisterPointCloudAlignment,
} from '../hooks/ingest/pointCloudAlignmentRegistry.js';
import { modelPointOnScene, scanPointOnScene, type Point3, type ScanPlacement } from './scanPlacement.js';

const placement: ScanPlacement = { v: 1, up: 'z', rotation: Math.PI / 2, translation: [10, 20, 3] };
/** (1, 0, 0) of the file, turned to (0, 1, 0) and moved. */
const POINT: Point3 = [1, 0, 0];
const TARGET: Point3 = [10, 21, 3];

it('a placed scan stays on the model through a new decode origin, a new frame, a realign and the CRS toggle', () => {
  const handle = { id: 34_401 };
  let drawn: ArrayLike<number> = [];
  const renderer = { setPointCloudTransform: (_h: { id: number }, m: Float32Array | Float64Array | null) => { drawn = m ?? []; } };
  let origin: Point3 = [0, 0, 0];
  let offset = { x: 0, y: 0, z: 0 };
  const onTarget = () => {
    const at = scanPointOnScene(drawn, origin, POINT), want = modelPointOnScene(TARGET, offset);
    for (const axis of ['x', 'y', 'z'] as const) assert.ok(Math.abs(at[axis] - want[axis]) < 1e-6, `${axis}: ${at[axis]} is not ${want[axis]}`);
  };
  registerPointCloudAlignment(handle, undefined);
  try {
    setHostScanPlacement(renderer, handle.id, placement);
    onTarget();
    origin = [500, -300, 8];
    retargetPointCloudDecodeOrigin(renderer, handle, origin);
    onTarget();
    offset = { x: 7, y: 1, z: -9 };
    reframeRegisteredPointClouds(renderer, offset);
    onTarget();
    realignRegisteredPointClouds(renderer, () => null);
    onTarget();
    applyPointCloudAlignmentToggle(renderer, false);
    onTarget();
    assert.deepEqual(hostPlacedCloud(handle.id).offset, offset);

    setHostScanPlacement(renderer, handle.id, null);
    const own = scanPointOnScene(drawn, origin, POINT), want = modelPointOnScene(POINT, offset);
    assert.deepEqual([own.x, own.y, own.z], [want.x, want.y, want.z]);
  } finally {
    reframeRegisteredPointClouds(renderer, { x: 0, y: 0, z: 0 });
    unregisterPointCloudAlignment(handle.id);
  }
});
