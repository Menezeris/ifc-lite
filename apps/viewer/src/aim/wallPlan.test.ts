/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addWall, changesOf, cornerEnds, draftOf, joinRooms, keptJoins, parseJoins, unjoinAll, mainAxis, moveCorner, parseWalls, removeWall, setThickness, slideWall, snap, tooShort, type P2, type PlanWall } from './wallPlan.js';

/** A room 4 x 3 m, corners shared. */
const ROOM: PlanWall[] = [
  { i: 0, a: [0, 0], b: [4, 0], t: 0.2 },
  { i: 1, a: [4, 0], b: [4, 3], t: 0.2 },
  { i: 2, a: [4, 3], b: [0, 3], t: 0.2 },
  { i: 3, a: [0, 3], b: [0, 0], t: 0.2 },
];
const near = (p: P2, q: P2) => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6, `${p} is not ${q}`);

describe('walls corrected over the model (AIM D-303)', () => {
  it('reads the walls of the answer and leaves out what is not a wall', () => {
    assert.deepEqual(parseWalls([ROOM[0], { i: 1, a: [0], b: [1, 1], t: 0.1 }, null, { ...ROOM[1], line: true, by_hand: true }]),
      [ROOM[0], { ...ROOM[1], line: true }]);
    assert.deepEqual(parseWalls(undefined), []);
  });

  it('keeps a corner together: the wall that meets there moves its end too', () => {
    const d = moveCorner(draftOf(ROOM), 'w0', 'b', [5, 0]);
    assert.deepEqual(changesOf(d), [
      { op: 'move', i: 0, a: [0, 0], b: [5, 0], t: 0.2 },
      { op: 'move', i: 1, a: [5, 0], b: [4, 3], t: 0.2 },
    ]);
  });

  it('drags a corner read from the drawing like a polyline: the other wall keeps its end beside it', () => {
    // Samuel 23 Dec: axes of a drawn corner stop half a wall short of each other; both ends go with the drag
    const read: PlanWall[] = [
      { i: 0, a: [0, 0], b: [3.9, 0], t: 0.2 },
      { i: 1, a: [4, 0.1], b: [4, 3], t: 0.2 },
      { i: 2, a: [3.9, 0.15], b: [2, 0.15], t: 0.1 }, // a partition beside wall 0, same direction: not a corner
    ];
    assert.deepEqual(cornerEnds(draftOf(read), 'w0', 'b').map((c) => `${c.key}:${c.end}`), ['w1:a']);
    const d = moveCorner(draftOf(read), 'w0', 'b', [4.9, 0]);
    near(d.walls[0].b, [4.9, 0]);
    near(d.walls[1].a, [5, 0.1]);
    near(d.walls[1].b, [4, 3]);
    assert.equal(d.walls[2], d.from[2]);
  });

  it('slides a wall square to its axis with the ends of its neighbours', () => {
    const d = slideWall(draftOf(ROOM), 'w1', -0.5);
    near(d.walls[1].a, [4.5, 0]);
    near(d.walls[1].b, [4.5, 3]);
    near(d.walls[0].b, [4.5, 0]);
    near(d.walls[2].a, [4.5, 3]);
    assert.equal(d.walls[3], d.from[3]);
  });

  it('takes along a wall that ends in the middle of the slid one, not the one that runs on', () => {
    const d = slideWall(draftOf([
      { i: 0, a: [0, 0], b: [4, 0], t: 0.2 },
      { i: 1, a: [4, 0], b: [8, 0], t: 0.2 },
      { i: 2, a: [2, 0.1], b: [2, 3], t: 0.1 },
    ]), 'w0', 0.5);
    near(d.walls[1].a, [4, 0]);
    near(d.walls[2].a, [2, 0.6]);
    near(d.walls[2].b, [2, 3]);
  });

  /** Two walls in one line that meet at [4, 0]; `more` stands around the corner. */
  const run = (...more: Omit<PlanWall, 'i'>[]) => draftOf([
    { i: 0, a: [0, 0], b: [4, 0], t: 0.2 },
    { i: 1, a: [4, 0], b: [8, 0], t: 0.15 },
    ...more.map((w, k) => ({ i: k + 2, ...w })),
  ]);

  it('closes the step to a wall that runs on with a short wall, and takes it away when the wall goes back', () => {
    const d = slideWall(run(), 'w0', 0.5);
    assert.deepEqual(changesOf(d), [
      { op: 'move', i: 0, a: [0, 0.5], b: [4, 0.5], t: 0.2 },
      { op: 'add', a: [4, 0], b: [4, 0.5], t: 0.15, joint: true },
    ]);
    const further = slideWall(d, 'w0', -1.5);
    assert.deepEqual(changesOf(further).slice(1), [{ op: 'add', a: [4, 0], b: [4, -1], t: 0.15, joint: true }]);
    assert.deepEqual(changesOf(slideWall(further, 'w0', 1)), []);
    // a short step too: only its end at the slid wall goes with it
    const short = slideWall(slideWall(run(), 'w0', 0.1), 'w0', 0.4);
    assert.deepEqual(changesOf(short).slice(1), [{ op: 'add', a: [4, 0], b: [4, 0.5], t: 0.15, joint: true }]);
  });

  it('adds no wall while the bodies of the two still touch', () => {
    assert.deepEqual(changesOf(slideWall(run(), 'w0', 0.05)), [{ op: 'move', i: 0, a: [0, 0.05], b: [4, 0.05], t: 0.2 }]);
  });

  it('closes the step with a boundary line when one of the two is only a line', () => {
    const d = slideWall(draftOf([{ i: 0, a: [0, 0], b: [4, 0], t: 0.2 }, { i: 1, a: [4, 0], b: [8, 0], t: 0, line: true }]), 'w0', 0.5);
    assert.deepEqual(changesOf(d)[1], { op: 'add', a: [4, 0], b: [4, 0.5], line: true, joint: true });
  });

  it('lets a wall that stands in the corner fill the step instead of a new one', () => {
    const room = run({ a: [4, 0], b: [4, 3], t: 0.1 });
    // into its length: it keeps it; past its end: it gets longer
    assert.deepEqual(changesOf(slideWall(room, 'w0', 0.5)), [{ op: 'move', i: 0, a: [0, 0.5], b: [4, 0.5], t: 0.2 }]);
    assert.deepEqual(changesOf(slideWall(room, 'w0', -0.5)), [
      { op: 'move', i: 0, a: [0, -0.5], b: [4, -0.5], t: 0.2 },
      { op: 'move', i: 2, a: [4, -0.5], b: [4, 3], t: 0.1 },
    ]);
    // slid into its length first, then back past its end
    assert.deepEqual(changesOf(slideWall(slideWall(room, 'w0', 0.5), 'w0', -1)), changesOf(slideWall(room, 'w0', -0.5)));
  });

  it('leaves a parallel wall that stands beside the slid one out of it', () => {
    const d = slideWall(draftOf([{ i: 0, a: [0, 0], b: [4, 0], t: 0.3 }, { i: 1, a: [0, 0.15], b: [4, 0.15], t: 0.05 }]), 'w0', -0.5);
    assert.deepEqual(changesOf(d), [{ op: 'move', i: 0, a: [0, -0.5], b: [4, -0.5], t: 0.3 }]);
  });

  it('says only what AIM has to change', () => {
    const start = draftOf(ROOM);
    assert.deepEqual(changesOf(start), []);
    const split = addWall(start, [2, 0], [2, 3], { line: true, t: 0.1 })!;
    const walled = addWall(split, [1, 0], [1, 3], { line: false, t: 0.15 })!;
    const d = setThickness(removeWall(walled, 'w3'), 'w0', 0.3);
    assert.deepEqual(changesOf(d), [
      { op: 'move', i: 0, a: [0, 0], b: [4, 0], t: 0.3 },
      { op: 'remove', i: 3 },
      { op: 'add', a: [2, 0], b: [2, 3], line: true },
      { op: 'add', a: [1, 0], b: [1, 3], t: 0.15 },
    ]);
    assert.deepEqual(changesOf(removeWall(split, 'n1')), []);
  });

  it('moves a boundary line without a thickness AIM would refuse', () => {
    const d = moveCorner(draftOf([{ i: 0, a: [0, 0], b: [4, 0], t: 0, line: true }]), 'w0', 'b', [3, 0]);
    assert.deepEqual(changesOf(d), [{ op: 'move', i: 0, a: [0, 0], b: [3, 0] }]);
  });

  it('refuses a wall too short to exist and a senseless thickness', () => {
    const d = draftOf(ROOM);
    assert.equal(addWall(d, [0, 0], [0.01, 0], { line: false, t: 0.1 }), null);
    assert.equal(setThickness(d, 'w0', 0), d);
    assert.equal(setThickness(d, 'w0', 5), d);
    assert.equal(tooShort(d), false);
    assert.equal(tooShort(moveCorner(d, 'w0', 'b', [0.01, 0])), true);
  });

  it('snaps to a corner first, then to the axis, else keeps the point', () => {
    const walls = draftOf(ROOM).walls;
    near(snap([3.9, 0.1], walls, 0.2), [4, 0]);
    near(snap([2, 0.1], walls, 0.2), [2, 0]);
    near(snap([2, 1.5], walls, 0.2), [2, 1.5]);
    near(snap([2, 0.1], walls, 0.2, { skip: new Set(['w0']) }), [2, 0.1]);
  });

  it('draws square to the building and ends square on the wall it meets', () => {
    const walls = draftOf(ROOM).walls;
    near(snap([2.1, 1.5], walls, 0.2, { from: [2, 0] }), [2, 1.5]);
    near(snap([2.1, 2.95], walls, 0.2, { from: [2, 0] }), [2, 3]);
    near(snap([3, 1.5], walls, 0.2, { from: [2, 0] }), [3, 1.5]);
  });

  it('takes the direction most wall length runs in', () => {
    const turn = Math.PI / 6;
    const at = (x: number, y: number): P2 => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
    const axis = mainAxis([...ROOM.map((w) => ({ a: at(...(w.a as [number, number])), b: at(...(w.b as [number, number])) })), { a: [0, 0], b: [1, 0] }]);
    near(axis, [Math.cos(turn), Math.sin(turn)]);
    near(mainAxis([]), [1, 0]);
  });
});

describe('joining rooms (Samuel 23 Dec)', () => {
  it('sends a point in each room, keeps the walls, and refuses one place twice', () => {
    const d = draftOf([{ i: 0, a: [0, 0], b: [5, 0], t: 0.2 }]);
    const joined = joinRooms(d, [1, 1], [3.12345, 1]);
    assert.ok(joined);
    assert.deepEqual(changesOf(joined), [{ op: 'join', a: [1, 1], b: [3.123, 1] }]);
    assert.equal(joinRooms(d, [1, 1], [1, 1.01]), null);
  });
});

describe('saved joins taken back (Samuel 23 Dec)', () => {
  it('parses the joins of AIM, takes them all back and sends unjoin', () => {
    const saved = parseJoins([{ j: 0, a: [1, 2], b: [3, 4] }, { j: 'x', a: [1, 2], b: [3, 4] }]);
    assert.deepEqual(saved, [{ j: 0, a: [1, 2], b: [3, 4] }]);
    const draft = draftOf([], saved);
    assert.equal(keptJoins(draft).length, 1);
    const back = unjoinAll(draft);
    assert.equal(keptJoins(back).length, 0);
    assert.deepEqual(changesOf(back), [{ op: 'unjoin', j: 0 }]);
  });
});
