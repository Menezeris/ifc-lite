/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { useViewerStore } from '../store/index.js';
import type { CameraViewpoint } from '../store/types.js';
import { isCommandMessage } from './command-protocol.js';
import { forgetScene, keepScene, returnScene } from './sceneKeep.js';

const store = () => useViewerStore.getState();
const pose = (x: number) => ({ position: { x, y: 0, z: 0 } }) as CameraViewpoint;
let camera = pose(1);

describe('the scene before a group of the host (AIM D-520)', () => {
  beforeEach(() => {
    forgetScene();
    camera = pose(1);
    useViewerStore.setState((s) => ({
      cameraCallbacks: { ...s.cameraCallbacks, getViewpoint: () => camera, applyViewpoint: (to: CameraViewpoint) => { camera = to; } },
      typeVisibility: { ...s.typeVisibility, spaces: false, spatialZones: true },
    }));
    store().restoreVisibilityState({ isolated: null, ghostExcept: new Set([7]), hidden: new Set([3]) });
  });

  const showRooms = (ids: number[]) => {
    store().restoreVisibilityState({ isolated: new Set(ids), ghostExcept: null, hidden: new Set() });
    useViewerStore.setState((s) => ({ typeVisibility: { ...s.typeVisibility, spaces: true } }));
    camera = pose(ids[0]);
  };

  it('comes back whole: camera, hidden, translucent, and the rooms go off again', () => {
    keepScene(true);
    showRooms([50]);
    keepScene(true); // another group in its place
    showRooms([60]);
    assert.equal(returnScene(), true);
    assert.deepEqual([store().isolatedEntities, [...store().ghostExceptEntities!], [...store().hiddenEntities]], [null, [7], [3]]);
    assert.deepEqual([store().typeVisibility.spaces, store().typeVisibility.spatialZones], [false, true]);
    assert.equal(camera.position.x, 1);
  });

  it('does not come back once the person showed everything in the viewer', () => {
    keepScene(true);
    showRooms([50]);
    store().restoreVisibilityState({ isolated: null, ghostExcept: null, hidden: new Set() });
    assert.equal(returnScene(), false);
    assert.equal(camera.position.x, 50);
    assert.equal(store().hiddenEntities.size, 0);
  });

  it('does not come back after another command took the scene over', () => {
    keepScene(true);
    showRooms([50]);
    forgetScene();
    assert.equal(returnScene(), false);
    assert.deepEqual([...store().isolatedEntities!], [50]);
  });

  it('reads only well formed messages', () => {
    const source = 'aim-bridge';
    assert.equal(isCommandMessage({ source, type: 'SCENE_KEEP', rest: true }), true);
    assert.equal(isCommandMessage({ source, type: 'SCENE_KEEP' }), false);
    assert.equal(isCommandMessage({ source, type: 'SCENE_RETURN' }), true);
    assert.equal(isCommandMessage({ source, type: 'SCENE_FRAME', guids: [] }), false);
    assert.equal(isCommandMessage({ source, type: 'SCENE_FRAME', guids: ['2O2Fr$t4X7Zf8NOew3FLOH'] }), true);
  });
});
