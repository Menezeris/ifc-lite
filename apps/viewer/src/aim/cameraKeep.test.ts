/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import '@/test/setup-dom.js';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { useViewerStore } from '@/store';
import { keepCameraAcrossLayouts } from './cameraKeep.js';
import { usePhotoCamera } from './photoCamera.js';

const at = (x: number) => ({ position: { x, y: 0, z: 0 }, target: { x, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 }, fov: 1, projectionMode: 'perspective' as const });
/** A 3D view that starts at `x`, as each layout has its own. */
const view = (x: number) => {
  let now = at(x);
  return { getViewpoint: () => now, applyViewpoint: (next: typeof now) => { now = next; }, frame: (to: number) => { now = at(to); } };
};
const register = (v: ReturnType<typeof view>) => useViewerStore.setState({ cameraCallbacks: v as never });
const wait = (ms: number) => new Promise((done) => { setTimeout(done, ms); });

describe('the view stays between the narrow and the wide layout (AIM D-455)', () => {
  let stop = () => {};
  beforeEach(() => {
    useViewerStore.setState({ isMobile: false, models: new Map([['m', {}]]) as never });
    stop = keepCameraAcrossLayouts();
  });
  afterEach(() => { stop(); usePhotoCamera.setState({ camera: null, away: false }); });

  it('gives it to the new 3D view, again after that one frames the model', async () => {
    register(view(7));
    const next = view(0);
    useViewerStore.setState({ isMobile: true });
    register(next);
    await wait(60);
    assert.equal(next.getViewpoint().position.x, 7);
    next.frame(0);
    await wait(60);
    assert.equal(next.getViewpoint().position.x, 7);
    // From the first click on, the view belongs to the person.
    window.dispatchEvent(new Event('pointerdown'));
    next.frame(3);
    await wait(60);
    assert.equal(next.getViewpoint().position.x, 3);
  });

  it('leaves the camera to a linked photo', async () => {
    register(view(7));
    const next = view(0);
    useViewerStore.setState({ isMobile: true });
    usePhotoCamera.setState({ camera: { world: null, guid: null, yaw: 0, pitch: 0, fov: 1 } });
    register(next);
    await wait(60);
    assert.equal(next.getViewpoint().position.x, 0);
  });
});
