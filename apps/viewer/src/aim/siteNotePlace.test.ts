/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert';

import { cameraYaw, cancelSiteNote, handleSiteNotePick, pinPointInBounds, placeSiteNote, setSiteNotePost, useSiteNotePlace } from './siteNotePlace.js';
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

describe('site note place mode (AIM D-404)', () => {
  const pick = (active: boolean) => handleSiteNotePick({ source: 'aim-bridge', type: 'SITE_NOTE_PICK', active });
  const place = { guid: 'g', storeyGuid: null, world: null, yaw: null, plan: null };
  const placing = () => useSiteNotePlace.getState().placing;

  it('is begun by the host and sends one place', () => {
    const sent: Array<{ type: string }> = [];
    setSiteNotePost(null);
    assert.strictEqual(pick(true), true);
    assert.strictEqual(placing(), false, 'nobody would get the place');

    setSiteNotePost((msg) => sent.push(msg));
    pick(true);
    assert.strictEqual(placing(), true);
    assert.strictEqual(placeSiteNote(place), true);
    assert.strictEqual(placeSiteNote(place), false);
    assert.deepStrictEqual(sent, [{ source: 'aim-bridge', type: 'SITE_NOTE_PLACE', ...place }]);
    setSiteNotePost(null);
  });

  it('tells the host when the person gives up, not when the host itself ends it', () => {
    const sent: Array<{ type: string }> = [];
    setSiteNotePost((msg) => sent.push(msg));
    pick(true);
    pick(false);
    cancelSiteNote();
    assert.deepStrictEqual(sent, []);
    pick(true);
    cancelSiteNote();
    assert.strictEqual(placing(), false);
    assert.deepStrictEqual(sent, [{ source: 'aim-bridge', type: 'SITE_NOTE_PLACE_CANCEL' }]);
    setSiteNotePost(null);
  });

  it('reads only its own message', () => {
    assert.strictEqual(handleSiteNotePick({ source: 'other', type: 'SITE_NOTE_PICK', active: true }), false);
    assert.strictEqual(handleSiteNotePick(null), false);
  });
});
