/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert';

import { cameraYaw, pinPointInBounds, placeSiteNote, setSiteNotePost, useSiteNotePlace } from './siteNotePlace.js';
import { pinOnPage, planPick, type PagePlacementLike } from './siteNoteGeometry.js';

/** AIM D-272: where a site note pin goes in 3D and on a plan page, and the place mode. */

// 1 page point = 0.01 m, page 1000 x 800 points = 10 m x 8 m, storey at IFC z 3.
const placement: PagePlacementLike = {
  affine: [0.01, 0, 0, 0, 0.01, 0],
  pageSize: [1000, 800],
  page: 1,
  storeyGuid: 'storey-2',
  storeyZ: 3,
};
const offset = { x: 0, y: 0, z: 0 };

function near(actual: number | null | undefined, expected: number): void {
  assert.ok(actual != null && Math.abs(actual - expected) < 1e-6, `expected ${expected}, got ${actual}`);
}

describe('site note geometry', () => {
  it('puts a room pin 1.5 m above its floor and an element pin in its centre', () => {
    assert.deepStrictEqual(pinPointInBounds({ min: { x: 0, y: 3, z: 0 }, max: { x: 4, y: 6, z: -2 } }), { x: 2, y: 4.5, z: -1 });
    near(pinPointInBounds({ min: { x: 0, y: 3, z: 0 }, max: { x: 1, y: 3.4, z: 1 } }).y, 3.2);
  });

  it('reads the camera heading in IFC plan terms', () => {
    near(cameraYaw({ position: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: -1 } }), 0);
    assert.strictEqual(cameraYaw({ position: { x: 0, y: 5, z: 0 }, target: { x: 0, y: 0, z: 0 } }), null);
  });

  it('turns a plan click into the pin and its 3D point, and projects the point back to the same place', () => {
    const pick = planPick(placement, offset, 'doc-1', 0.25, 0.5);
    assert.deepStrictEqual(pick.plan, { documentId: 'doc-1', page: 1, u: 0.25, v: 0.5 });
    near(pick.world?.x, 2.5);
    near(pick.world?.y, 4.5);
    near(pick.world?.z, -4);
    const at = pinOnPage(placement, offset, 'doc-1', { world: pick.world! });
    near(at?.left, 25);
    near(at?.top, 50);
  });

  it('keeps pins of other storeys and other pages off the page', () => {
    assert.strictEqual(pinOnPage(placement, offset, 'doc-1', { world: { x: 2, y: 12, z: -4 } }), null);
    assert.strictEqual(pinOnPage(placement, offset, 'doc-1', { world: { x: 2, y: 4, z: -4 }, plan: { documentId: 'doc-2', page: 1, u: 0.1, v: 0.1 } }), null);
    const own = pinOnPage(placement, offset, 'doc-1', { world: { x: 2, y: 4, z: -4 }, plan: { documentId: 'doc-1', page: 1, u: 0.1, v: 0.2 } });
    near(own?.left, 10);
    near(own?.top, 20);
  });
});

describe('site note place mode', () => {
  it('starts only when the host handles notes and sends one place', () => {
    const sent: Array<{ type: string; guid: string | null }> = [];
    setSiteNotePost((msg) => sent.push(msg));
    useSiteNotePlace.getState().start();
    assert.strictEqual(useSiteNotePlace.getState().placing, false);

    useSiteNotePlace.getState().setAvailable(true);
    useSiteNotePlace.getState().start();
    assert.strictEqual(placeSiteNote({ guid: 'g', storeyGuid: null, world: null, yaw: null, plan: null }), true);
    assert.strictEqual(sent.length, 1);
    assert.strictEqual(sent[0].type, 'SITE_NOTE_PLACE');
    assert.strictEqual(sent[0].guid, 'g');
    assert.strictEqual(placeSiteNote({ guid: 'g', storeyGuid: null, world: null, yaw: null, plan: null }), false);
    setSiteNotePost(null);
    assert.strictEqual(useSiteNotePlace.getState().available, false);
  });
});
