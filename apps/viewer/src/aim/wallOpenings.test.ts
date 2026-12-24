/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addOpening, fillingOf, moveOpening, openingChanges, openingEnds, parseOpenings, removeOpening, setFilling, setOpeningKind, setOpeningWidth, shownOpenings, stretchOpening, tagsOf, tooWide } from './wallOpenings.js';
import type { PlanFit } from './sheetFit.js';
import { fitCorner, fitDrawn, fitMiddle, sameOpening } from './wallDraftFit.js';
import { addWall, changesOf, draftOf, moveCorner, removeWall, slideWall, type P2, type PlanWall, type WallDraft } from './wallPlan.js';

/** A room 4 x 3 m with a door in the lower wall and a window in the upper one. */
const ROOM: PlanWall[] = [
  { i: 0, a: [0, 0], b: [4, 0], t: 0.2 },
  { i: 1, a: [4, 0], b: [4, 3], t: 0.2 },
  { i: 2, a: [4, 3], b: [0, 3], t: 0.2 },
  { i: 3, a: [0, 3], b: [0, 0], t: 0.2 },
];
const HOLES = [
  { id: 'd1', at: [1, 0.01], w: 0.9, kind: 'door', wall: 0 },
  { id: 'v1', at: [2, 3], w: 1.2, kind: 'window', wall: 2 },
];
const room = (): WallDraft => draftOf(ROOM, [], parseOpenings(HOLES));
const at = (d: WallDraft, id: string) => shownOpenings(d).find((o) => o.id === id);
const near = (p: P2 | undefined, q: P2) => assert.ok(p && Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6, `${p} is not ${q}`);

describe('openings in the walls of a drawing (AIM D-321)', () => {
  it('reads the openings of the answer and leaves out what is not one', () => {
    assert.deepEqual(parseOpenings([HOLES[0], { id: 'x', at: [1], w: 1, kind: 'door' }, { ...HOLES[0], kind: 'gate' }, null]).map((o) => [o.id, o.wall]), [['d1', 'w0']]);
    assert.deepEqual(parseOpenings(undefined), []);
  });

  it('changes nothing by itself: an opening stays where AIM read it', () => {
    near(at(room(), 'd1')?.at, [1, 0.01]);
    assert.deepEqual(changesOf(room()), []);
  });

  it('goes along with its wall, and AIM is not told what it does itself', () => {
    const d = slideWall(room(), 'w0', 0.5);
    near(at(d, 'd1')?.at, [1, 0.5]);
    assert.ok(changesOf(d).length > 0);
    assert.deepEqual(openingChanges(d), []);
  });

  it('never sticks out of a wall that got shorter', () => {
    const d = moveCorner(room(), 'w0', 'a', [1, 0]);
    near(at(d, 'd1')?.at, [1.45, 0]);
  });

  it('goes away with its wall', () => {
    const d = removeWall(room(), 'w0');
    assert.equal(at(d, 'd1'), undefined);
    assert.deepEqual(changesOf(d), [{ op: 'remove', i: 0 }]);
  });

  it('stays when a new wall is drawn in the place of the old one', () => {
    const d = addWall(removeWall(room(), 'w0'), [0, 0], [4, 0], { line: false, t: 0.3 });
    assert.equal(at(d!, 'd1')?.wall, 'n1');
  });

  it('moves along the wall, not out of it', () => {
    const d = moveOpening(room(), 'd1', [9, 0.1]);
    near(at(d, 'd1')?.at, [3.55, 0]);
    assert.deepEqual(changesOf(d), [{ op: 'opening_move', id: 'd1', at: [3.55, 0] }]);
  });

  it('moves into another wall', () => {
    const d = moveOpening(room(), 'd1', [3.98, 1.5]);
    assert.equal(at(d, 'd1')?.wall, 'w1');
    near(at(d, 'd1')?.at, [4, 1.5]);
    // and is taken away explicitly when that wall goes: AIM would keep it in the old one
    assert.deepEqual(openingChanges(removeWall(d, 'w1')), [{ op: 'opening_remove', id: 'd1' }]);
  });

  it('gets wider by one end, the other stays', () => {
    const d = stretchOpening(room(), 'v1', 'b', [0.5, 3.2]);
    const ends = openingEnds(at(d, 'v1')!);
    near(ends?.a, [2.6, 3]);
    near(ends?.b, [0.5, 3]);
    assert.deepEqual(changesOf(d), [{ op: 'opening_move', id: 'v1', at: [1.55, 3], w: 2.1 }]);
  });

  it('takes a width as a number, only one that fits', () => {
    assert.equal(at(setOpeningWidth(room(), 'd1', 1.6), 'd1')?.w, 1.6);
    assert.equal(at(setOpeningWidth(room(), 'd1', 5), 'd1')?.w, 0.9);
    assert.equal(at(setOpeningWidth(room(), 'd1', 0.05), 'd1')?.w, 0.9);
  });

  it('is added in the wall under the point, changed and removed', () => {
    const made = addOpening(room(), [3.95, 2.9], 'opening');
    assert.ok(made);
    near(at(made.draft, made.id)?.at, [4, 2.55]);
    assert.deepEqual(changesOf(made.draft), [{ op: 'opening_add', at: [4, 2.55], w: 0.9, kind: 'opening' }]);
    assert.deepEqual(changesOf(setOpeningKind(made.draft, made.id, 'door')), [{ op: 'opening_add', at: [4, 2.55], w: 0.9, kind: 'door' }]);
    assert.deepEqual(changesOf(removeOpening(made.draft, made.id)), []);
    assert.equal(addOpening(room(), [2, 1.5], 'door'), null);
    assert.deepEqual(changesOf(removeOpening(room(), 'd1')), [{ op: 'opening_remove', id: 'd1' }]);
  });

  it('says when a set opening no longer fits its wall', () => {
    const wide = setOpeningWidth(room(), 'd1', 3.5);
    assert.equal(tooWide(wide), false);
    assert.equal(tooWide(moveCorner(wide, 'w0', 'a', [2, 0])), true);
  });
});

describe('gestures laid on the lines of the drawing', () => {
  /** A drawing whose lines are all 4 cm further along the normal, and whose door frame lies 10 cm inside each jamb. */
  const fit: PlanFit = { wall: () => 0.04, jamb: (_host, _at, end) => (end === 'a' ? 0.14 : -0.06) };

  it('puts a door in the middle between the lines at both its ends and keeps its width', () => {
    const d = fitMiddle(room(), 'd1', fit);
    near(at(d, 'd1')?.at, [1.04, 0]);
    assert.equal(at(d, 'd1')?.w, 0.9);
    const lone = room();
    assert.equal(fitMiddle(lone, 'd1', { ...fit, jamb: (_h, _a, end) => (end === 'a' ? 0.1 : null) }), lone);
  });

  it('moves a corner onto the lines of both walls that meet in it', () => {
    near(fitCorner(room(), 'w0', 'b', [4, 0], fit), [3.96, 0.04]);
  });

  it('lays a drawn wall on the lines, but not one that goes on from another', () => {
    const drawn = addWall(room(), [1, 1.5], [3, 1.5], { line: false, t: 0.1 })!;
    near(fitDrawn(drawn, 'n1', fit).walls.at(-1)?.a, [1, 1.54]);
    const on = addWall(room(), [4, 0], [6, 0], { line: false, t: 0.2 })!;
    assert.equal(fitDrawn(on, 'n1', fit), on);
  });

  it('knows an opening that came back to its place, also one read beside the axis', () => {
    assert.equal(sameOpening(room(), moveOpening(room(), 'd1', [1.005, 0]), 'd1'), true);
    assert.equal(sameOpening(room(), moveOpening(room(), 'd1', [1.1, 0]), 'd1'), false);
  });

  it('says what the door in it is, and only what is new goes to AIM', () => {
    const leaf = { way: 'swing', hinge: 'a', side: 'left' } as const;
    const from = draftOf(ROOM, [], parseOpenings([{ ...HOLES[0], h: 2, tag: 'DD02', leaf, own: ['h', 'x'] }, { ...HOLES[1], leaf: { way: 'up' } }]));
    assert.deepEqual(fillingOf(at(from, 'd1')!), { h: 2, tag: 'DD02', leaf });
    assert.equal(at(from, 'v1')?.fill, undefined);
    const said = setFilling(setFilling(from, 'd1', { h: 2.1, tag: 'DD05' }), 'd1', { leaf: { ...leaf, hinge: 'b' } });
    assert.deepEqual(openingChanges(said), [{ op: 'opening_move', id: 'd1', at: [1, 0], h: 2.1, tag: 'DD05', leaf: { ...leaf, hinge: 'b' } }]);
    assert.deepEqual(tagsOf(said, 'door'), ['DD05']);
    // the same as AIM has is no change; back to the drawing only what a person said there
    assert.deepEqual(openingChanges(setFilling(from, 'd1', { h: 2, tag: null })), []);
    assert.deepEqual(openingChanges(setFilling(from, 'd1', { h: null })).map((c) => 'h' in c && c.h), [null]);
  });

  it('says the leaf again when a door goes into another wall', () => {
    const from = draftOf(ROOM, [], parseOpenings([{ ...HOLES[0], leaf: { way: 'swing', hinge: 'b', side: 'right' }, own: ['leaf'] }]));
    const [change] = openingChanges(moveOpening(from, 'd1', [4, 1.5]));
    assert.deepEqual('leaf' in change && change.leaf, { way: 'swing', hinge: 'b', side: 'right' });
  });
});
