/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { viewerDirection, viewOutline } from './siteNoteGeometry.js';
import { BOX_INSET, PITCH_LIMIT, clampPitch, clampToBox, editedMessage, handleCaptureEdit, normalizeYaw, parseCaptureEdit, saveCaptureEdit, setCaptureEditPost, useCapturePinEdit, yawDegrees, yawToward } from './capturePinEdit.js';

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const box = { min: { x: 0, y: 0, z: 0 }, max: { x: 4, y: 3, z: 5 } };

describe('capture pin edit', () => {
  it('keeps the point inside the room box, height included', () => {
    assert.deepEqual(clampToBox({ x: -1, y: 9, z: 2 }, box), { x: BOX_INSET, y: 3 - BOX_INSET, z: 2 });
    assert.deepEqual(clampToBox({ x: -1, y: 9, z: 2 }, null), { x: -1, y: 9, z: 2 });
  });

  it('turns toward a dragged point (inverse of viewerDirection)', () => {
    const from = { x: 1, y: 1, z: 1 };
    for (const yaw of [0, 0.5, -2, 3]) {
      const d = viewerDirection(yaw);
      close(yawToward(from, { x: from.x + d.x, z: from.z + d.z })!, normalizeYaw(yaw));
    }
    assert.equal(yawToward(from, { x: 1, z: 1 }), null);
  });

  it('limits the tilt and wraps the heading', () => {
    assert.equal(clampPitch(3), PITCH_LIMIT);
    assert.equal(clampPitch(Number.NaN), 0);
    close(normalizeYaw(Math.PI * 3), Math.PI);
    assert.equal(yawDegrees(-Math.PI / 2), 270);
  });

  it('tilts the cone with pitch', () => {
    const world = { x: 0, y: 1, z: 0 };
    const flat = viewOutline({ kind: 'photo', world, yaw: 0 });
    const up = viewOutline({ kind: 'photo', world, yaw: 0, pitch: Math.PI / 6 });
    close(flat[2].y, 1);
    assert.ok(up[2].y > 1.5);
    assert.ok(Math.abs(up[2].z) < Math.abs(flat[2].z));
  });

  it('reads CAPTURE_EDIT only from the bridge', () => {
    assert.deepEqual(parseCaptureEdit({ source: 'aim-bridge', type: 'CAPTURE_EDIT', id: 'c1' }), { id: 'c1' });
    assert.deepEqual(parseCaptureEdit({ source: 'aim-bridge', type: 'CAPTURE_EDIT', id: null }), { id: null });
    assert.equal(parseCaptureEdit({ source: 'other', type: 'CAPTURE_EDIT', id: 'c1' }), null);
    assert.equal(parseCaptureEdit({ source: 'aim-bridge', type: 'CAPTURE_EDIT', id: 3 }), null);
  });

  it('saves the draft to the host and ends the edit', () => {
    const sent: unknown[] = [];
    setCaptureEditPost((m) => sent.push(m));
    assert.equal(handleCaptureEdit({ source: 'aim-bridge', type: 'CAPTURE_EDIT', id: 'c1' }), true);
    useCapturePinEdit.getState().begin({ world: { x: 9, y: 1.23456, z: 2 }, yaw: 7, pitch: 0.1 }, box);
    useCapturePinEdit.getState().update({ world: { x: 2, y: -5, z: 2 } });
    assert.equal(saveCaptureEdit(), true);
    assert.deepEqual(sent[0], editedMessage('c1', { world: { x: 2, y: BOX_INSET, z: 2 }, yaw: normalizeYaw(7), pitch: 0.1 }));
    assert.equal(useCapturePinEdit.getState().id, null);
    assert.equal(saveCaptureEdit(), false);
    setCaptureEditPost(null);
  });
});
