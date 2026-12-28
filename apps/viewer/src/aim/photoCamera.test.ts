/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { MeshData } from '@ifc-lite/geometry';

import { PHOTO_FOV_MAX, PHOTO_PITCH_LIMIT, dragPose, dropPhotoCamera, endPhotoCamera, handlePhotoCamera, leavePhotoPlace, limitPose, modelFov, parsePhotoCamera, setPhotoCameraPost, targetOf, usePhotoCamera } from './photoCamera.js';
import { cornersOnly, insideOutline, landmarksInScene, openingOf, openingsOf, roomOf, standInside } from './photoLandmarks.js';
import { viewerDirection } from './siteNoteGeometry.js';
import { cameraYaw } from './siteNotePlace.js';

const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const GUID = '0123456789012345678901';
const envelope = { source: 'aim-bridge', type: 'PHOTO_CAMERA' };
const pose = { yaw: 0.4, pitch: 0.1, fov: 1 };

function mesh(positions: number[], indices: number[], origin?: [number, number, number]): MeshData {
  return { expressId: 1, positions: new Float32Array(positions), normals: new Float32Array(positions.length), indices: new Uint32Array(indices), color: [1, 1, 1, 1], ...(origin ? { origin } : {}) };
}

/** An L-shaped room, 3 m high, as a prism of triangles. */
const L: [number, number][] = [[0, 0], [6, 0], [6, 2], [3, 2], [3, 5], [0, 5]];
function prism(origin?: [number, number, number]): MeshData {
  const low = L.flatMap(([x, z]) => [x, 0, z]);
  const high = L.flatMap(([x, z]) => [x, 3, z]);
  const cap = [0, 1, 2, 0, 2, 3, 0, 3, 5, 3, 4, 5];
  const sides = L.flatMap((_, i) => [i, (i + 1) % 6, i + 6, (i + 1) % 6, ((i + 1) % 6) + 6, i + 6]);
  return mesh([...low, ...high], [...cap, ...cap.map((i) => i + 6), ...sides], origin);
}

afterEach(() => setPhotoCameraPost(null));

describe('the camera of a linked photo', () => {
  it('looks along the heading the pins and the site notes use', () => {
    const at = { x: 1, y: 1.5, z: 2 };
    for (const yaw of [0, 1.2, -2.5]) {
      const target = targetOf(at, { ...pose, yaw, pitch: 0 });
      close(target.x - at.x, viewerDirection(yaw).x);
      close(target.z - at.z, viewerDirection(yaw).z);
      close(cameraYaw({ position: at, target })!, yaw);
    }
    assert.ok(targetOf(at, { ...pose, pitch: 0.5 }).y > at.y);
  });

  it('follows the pointer: the picture moves with a drag', () => {
    const next = dragPose(pose, 100, 50, 500);
    close(next.yaw, pose.yaw + 0.2);
    close(next.pitch, pose.pitch + 0.1);
  });

  it('stops before straight up and keeps the field of view usable', () => {
    assert.deepEqual(limitPose({ yaw: Math.PI * 2.5, pitch: 9, fov: 9 }), { yaw: Math.PI / 2, pitch: PHOTO_PITCH_LIMIT, fov: PHOTO_FOV_MAX });
  });

  it('shows the model as big as the photo on a canvas of another height', () => {
    const pixelsAhead = (fov: number, height: number) => height / 2 / Math.tan(fov / 2);
    const camera = { fov: 1.2, height: 440 };
    close(pixelsAhead(modelFov(camera, 822), 822), pixelsAhead(1.2, 440));
    close(modelFov(camera, 440), 1.2);
    assert.ok(modelFov({ fov: PHOTO_FOV_MAX, height: 100 }, 2000) < Math.PI * 0.75);
    // an older host says no height, and a canvas not laid out yet has none
    assert.equal(modelFov({ fov: 1.2 }, 822), 1.2);
    assert.equal(modelFov(camera, 0), 1.2);
  });

  it('checks what the host sends', () => {
    const camera = { world: { x: 1, y: 2, z: 3 }, guid: GUID, ...pose };
    assert.deepEqual(parsePhotoCamera({ ...envelope, camera }), { camera });
    assert.equal(parsePhotoCamera({ ...envelope, camera: { ...camera, height: 440 } })?.camera?.height, 440);
    assert.deepEqual(parsePhotoCamera({ ...envelope, camera: { ...camera, height: 0 } })?.camera, camera);
    assert.deepEqual(parsePhotoCamera({ ...envelope, camera: { ...camera, world: { x: 'a' }, guid: 'x' } })?.camera, { ...camera, world: null, guid: null });
    assert.deepEqual(parsePhotoCamera({ ...envelope, camera: null }), { camera: null });
    assert.equal(parsePhotoCamera({ ...envelope, camera: { yaw: 1 } }), null);
    assert.equal(parsePhotoCamera({ ...envelope, source: 'x', camera }), null);
    assert.equal(handlePhotoCamera({ ...envelope, type: 'FOCUS' }), false);
  });

  it('links and lets go of the photo', () => {
    setPhotoCameraPost(() => {});
    assert.equal(handlePhotoCamera({ ...envelope, camera: { world: null, guid: GUID, ...pose } }), true);
    assert.equal(usePhotoCamera.getState().camera?.guid, GUID);
    setPhotoCameraPost(null);
    assert.equal(usePhotoCamera.getState().camera, null);
  });
});

describe('leaving the photo from the 3D view', () => {
  const linked = { ...envelope, camera: { world: null, guid: GUID, ...pose, label: 'Kitchen, 1.10' } };

  it('frees the view and tells the host once', () => {
    const sent: unknown[] = [];
    setPhotoCameraPost((m) => sent.push(m));
    handlePhotoCamera(linked);
    assert.equal(usePhotoCamera.getState().camera?.label, 'Kitchen, 1.10');
    endPhotoCamera();
    endPhotoCamera();
    assert.equal(usePhotoCamera.getState().camera, null);
    assert.deepEqual(sent, [{ source: 'aim-bridge', type: 'PHOTO_ENDED' }]);
  });

  it('leaves the camera to whoever walked away, until the host turns the photo again', () => {
    const sent: unknown[] = [];
    setPhotoCameraPost((m) => sent.push(m));
    leavePhotoPlace();
    assert.deepEqual(sent, []);
    handlePhotoCamera(linked);
    leavePhotoPlace();
    leavePhotoPlace();
    assert.deepEqual(sent, [{ source: 'aim-bridge', type: 'PHOTO_AWAY' }]);
    assert.equal(usePhotoCamera.getState().away, true);
    handlePhotoCamera({ ...linked, camera: { ...linked.camera, cross: true, locked: false } });
    const { away, camera } = usePhotoCamera.getState();
    assert.deepEqual([away, camera?.cross, camera?.locked], [false, true, false]);
  });

  it('lets the model go without closing the photo when its room has left the scene (AIM D-455)', () => {
    const sent: unknown[] = [];
    setPhotoCameraPost((m) => sent.push(m));
    handlePhotoCamera(linked);
    dropPhotoCamera();
    assert.equal(usePhotoCamera.getState().camera, null);
    assert.deepEqual(sent, [{ source: 'aim-bridge', type: 'PHOTO_AWAY' }]);
  });

  it('shows no name the host did not send as text', () => {
    assert.equal(parsePhotoCamera({ ...linked, camera: { ...linked.camera, label: 7 } })?.camera?.label, undefined);
    assert.equal(parsePhotoCamera({ ...linked, camera: { ...linked.camera, label: 'x'.repeat(500) } })?.camera?.label?.length, 200);
  });
});

describe('what can be recognised in the photo', () => {
  it('reads the corners of an L-shaped room, its local frame included', () => {
    const room = roomOf([prism([10, 1, 20])]);
    assert.ok(room);
    close(room.floor, 1);
    close(room.ceiling, 4);
    const sorted = (p: [number, number][]) => [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    assert.deepEqual(sorted(room.outline), sorted(L.map(([x, z]) => [x + 10, z + 20])));
    assert.equal(insideOutline([11, 24], room.outline), true);
    assert.equal(insideOutline([15, 24], room.outline), false);
  });

  it('leaves out points on a straight wall and an open floor', () => {
    assert.deepEqual(cornersOnly([[0, 0], [2, 0], [4, 0], [4, 4], [0, 4]]), [[0, 0], [4, 0], [4, 4], [0, 4]]);
    assert.equal(roomOf([mesh([0, 0, 0, 1, 0, 0, 0, 0, 1], [0, 1, 2])]), null);
  });

  it('measures a door in a turned wall and keeps only the openings of the room', () => {
    const [c, s] = [Math.cos(0.5), Math.sin(0.5)];
    const leaf = [0, 0.9].flatMap((a) => [0, 2.1].flatMap((y) => [0, 0.05].flatMap((t) => [a * c - t * s, y, a * s + t * c])));
    const door = openingOf('door', [mesh(leaf, [0, 1, 2])])!;
    close(Math.hypot(door.ends[0][0] - door.ends[1][0], door.ends[0][1] - door.ends[1][1]), 0.9, 1e-3);
    close(door.top - door.bottom, 2.1, 1e-3);

    const room = roomOf([prism()])!;
    const at = (x: number, z: number, bottom = 0) => ({ kind: 'door' as const, ends: [[x, z], [x + 0.9, z]] as [[number, number], [number, number]], bottom, top: bottom + 2 });
    assert.deepEqual(openingsOf([at(1, -0.1), at(4, 4), at(1, 0, 3.2)], room, null), [at(1, -0.1)]);
    assert.deepEqual(openingsOf([at(1, 0), at(50, 0)], null, { x: 1, y: 1, z: 1 }), [at(1, 0)]);
  });

  it('stands in the middle of a room, and in its widest part when the middle is in a wall', () => {
    const box: [number, number][] = [[0, 0], [4, 0], [4, 4], [0, 4]];
    assert.deepEqual(standInside({ x: 2, y: 1.5, z: 2 }, box), { x: 2, y: 1.5, z: 2 });
    const bend: [number, number][] = [[0, 0], [10, 0], [10, 3], [2, 3], [2, 10], [0, 10]];
    const stand = standInside({ x: 5, y: 1.5, z: 5 }, bend);
    assert.ok(insideOutline([stand.x, stand.z], bend));
    assert.equal(stand.y, 1.5);
    assert.ok(Math.abs(stand.z - 1.5) < 0.25, `in the 3 m wide part, not the 2 m one: ${JSON.stringify(stand)}`);
  });

  it('answers with nothing when there is no room and no place', () => {
    assert.deepEqual(landmarksInScene(null, null), { room: null, openings: [] });
  });
});
