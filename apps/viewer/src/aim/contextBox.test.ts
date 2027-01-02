/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import '@/test/setup-dom.js';
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { useViewerStore } from '@/store/index.js';
import type { CameraViewpoint } from '@/store/types.js';
import { openedBox, showInContext } from './contextBox.js';
import { forgetScene, returnScene } from './sceneKeep.js';
import { isSectionBoxMessage } from './sectionBox.js';
import { sectionBoxForEntities } from './sectionBoxScene.js';
import { FAR_WALL, FLOOR, SPACE, WALL_L, seedBoxCutModel } from './sectionBoxScene.test-support.js';

const store = () => useViewerStore.getState();
let camera = 'before';
let framed: number[] = [];

beforeEach(async () => {
  forgetScene();
  await seedBoxCutModel();
  camera = 'before';
  framed = [];
  useViewerStore.setState({
    cameraCallbacks: {
      getViewpoint: () => ({ pose: camera }) as unknown as CameraViewpoint,
      applyViewpoint: (to: CameraViewpoint) => { camera = (to as unknown as { pose: string }).pose; },
      frameBounds: async (min, max) => { camera = 'box'; framed = [min.y, max.y]; return true; },
    },
  });
  useViewerStore.setState((s) => ({ typeVisibility: { ...s.typeVisibility, spaces: true, spatialZones: false } }));
  store().restoreVisibilityState({ isolated: new Set([SPACE]), ghostExcept: null, hidden: new Set([WALL_L, FLOOR]) });
});

const show = (id: number) => showInContext([id], sectionBoxForEntities([id])!);

describe('an element with its surroundings (AIM D-532)', () => {
  it('cuts a box around the room, open from above, ends the isolation and frames it', async () => {
    await show(SPACE);
    const { box, enabled } = store().sectionPlane;
    assert.equal(enabled, true);
    assert.ok(Math.abs(box!.max[1] - 2.65) < 1e-5 && Math.abs(box!.min[1] + 0.25) < 1e-5);
    assert.equal(store().isolatedEntities, null);
    assert.equal(store().typeVisibility.spaces, false);
    assert.deepEqual([...store().hiddenEntities], [WALL_L, FLOOR]);
    assert.deepEqual(framed, [box!.min[1], box!.max[1]]);
  });

  it('puts back the scene, the camera and the cuts of the person, also after a second element', async () => {
    store().addSectionPlane('down');
    store().addSectionPlane('front');
    const cuts = [store().sectionPlane, ...store().inactiveSectionPlanes];
    await show(SPACE);
    assert.equal(store().inactiveSectionPlanes.length, 0);
    await show(WALL_L);
    assert.equal(store().hiddenEntities.has(WALL_L), false);
    assert.equal(returnScene(), true);
    assert.deepEqual([store().sectionPlane, ...store().inactiveSectionPlanes], cuts);
    assert.deepEqual([...store().isolatedEntities!], [SPACE]);
    assert.deepEqual([...store().hiddenEntities], [WALL_L, FLOOR]);
    assert.equal(camera, 'before');
    assert.deepEqual([store().typeVisibility.spaces, store().typeVisibility.spatialZones], [true, false]);
  });

  it('leaves no box behind when there was no cut', async () => {
    await show(FAR_WALL);
    assert.ok(store().sectionPlane.box);
    returnScene();
    assert.equal(store().sectionPlane.enabled, false);
    assert.equal(store().sectionPlane.box ?? null, null);
  });

  it('opens only a box that reaches over the top of the room', () => {
    const box = { min: [0, 0, 0] as [number, number, number], max: [1, 3, 1] as [number, number, number] };
    assert.equal(openedBox(box, null), box);
    assert.equal(openedBox(box, 9), box);
    assert.equal(openedBox(box, 2).max[1], 1.95);
  });

  it('reads the context only with the automatic box', () => {
    const message = { source: 'aim-bridge', type: 'SET_SECTION_BOX', guids: ['G'], context: true };
    assert.equal(isSectionBoxMessage({ ...message, auto: true }), true);
    assert.equal(isSectionBoxMessage(message), false);
  });
});
