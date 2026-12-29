/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { EntityBox } from './docEntities.js';
import type { DocLink } from './docLinks.js';
import { optionsOf, rankElements, rankLinks, roomAt, type MarkPlacement } from './realityElements.js';
import type { RealityShape, RealityTool } from './realityLayerStore.js';

/** A page of 100 x 100 points where 1 % is 0.1 m, so the page is 10 x 10 m with y down. */
const PLAN: MarkPlacement = { affine: [0.1, 0, 0, 0, 0.1, 0], pageSize: [100, 100], storeyZ: 3 };
const box = (guid: string, ifcType: string, [x0, y0, z0]: number[], [x1, y1, z1]: number[]): EntityBox =>
  ({ guid, ifcType, name: guid, min: { x: x0!, y: y0!, z: z0! }, max: { x: x1!, y: y1!, z: z1! } });
const mark = (kind: RealityTool, x0: number, y0: number, x1: number, y1: number): RealityShape => ({ page: 1, kind, points: [{ x: x0, y: y0 }, { x: x1, y: y1 }] });

const HOUSE = [
  box('partition', 'IfcWallStandardCase', [4, 1, 3], [4.1, 5, 6]),
  box('long', 'IfcWall', [0, 5, 3], [10, 5.3, 6]),
  box('door', 'IfcDoor', [4, 2, 3], [4.1, 2.9, 5]),
  box('upstairs', 'IfcWall', [4, 1, 6], [4.1, 5, 9]),
  box('floor', 'IfcSlab', [0, 0, 2.8], [10, 10, 3.4]),
  box('room', 'IfcSpace', [0, 0, 3], [4, 5, 6]),
  box('hall', 'IfcSpace', [0, 0, 3], [10, 5, 6]),
];
// the page has its origin top left: y of the model 1 to 5 is 90 to 50 % of the page
const first = (m: RealityShape, p = PLAN) => rankElements(HOUSE, p, m)[0]?.option.guid;

describe('the elements a change is about (AIM D-462)', () => {
  it('on a plan it is the element the mark covers, of this storey, never the slab under everything', () => {
    assert.equal(first(mark('cross', 39, 51, 42, 89)), 'partition');
    assert.equal(first(mark('cross', 39, 71, 42, 80)), 'door');
    assert.equal(first(mark('line', 40.5, 52, 40.5, 88)), 'partition', 'a line along the wall has no width of its own');
    assert.equal(first(mark('arrow', 39, 80, 60, 48.5)), 'long', 'an arrow is about its tip');
    assert.equal(first(mark('cross', 60, 10, 70, 20)), 'floor', 'the slab only when nothing else is there');
    assert.ok(!rankElements(HOUSE, PLAN, mark('cross', 39, 51, 42, 89)).some((h) => h.option.guid === 'upstairs'));
  });

  it('on a section it is the element that is cut, or the nearest behind it', () => {
    // a cut along x at y = 3, looking to larger y; up is up
    const cut: MarkPlacement = { ...PLAN, plane: { origin: [0, 3, 0], u: [1, 0, 0], v: [0, 0, 1] } };
    // z 3 to 6 is 70 to 40 % of the page
    assert.equal(first(mark('cross', 39, 41, 42, 69), cut), 'partition');
    assert.equal(first(mark('cross', 60, 41, 70, 69), cut), 'long');
    assert.equal(first(mark('cross', 39, 11, 42, 39), cut), 'upstairs');
  });

  it('chooses the element of a mark that denies it; a new thing gets its room, or the storey', () => {
    const find = (m: RealityShape) => ({ hits: rankElements(HOUSE, PLAN, m), room: roomAt(HOUSE, PLAN, m) });
    const storey = { guid: 'storey', label: '1NP', ifcType: 'IfcBuildingStorey', kind: 'storey' as const };
    const chosen = (marks: RealityShape[]) => optionsOf(marks, find, storey).filter((o) => o.chosen).map((o) => o.guid);
    assert.deepEqual(chosen([mark('cross', 39, 51, 42, 89), mark('line', 44, 52, 44, 88), mark('dim', 41, 60, 44, 60)]), ['partition']);
    assert.deepEqual(chosen([mark('line', 20, 52, 20, 88)]), ['room'], 'the smaller of two rooms over each other');
    assert.deepEqual(chosen([mark('line', 20, 10, 30, 10)]), ['storey']);
    // without the model only the labels of the drawing are known: a label near the mark is offered, the person says which
    const byLabel = () => ({ hits: rankLinks([{ status: 'unique', targets: [{ guid: 'sink', ref: 'K1', name: null }], x: 0.38, y: 0.5, w: 0.05, h: 0.4 } as unknown as DocLink], mark('cross', 39, 51, 42, 89)), room: null });
    assert.deepEqual(optionsOf([mark('cross', 39, 51, 42, 89)], byLabel, storey).map((o) => [o.guid, o.chosen]), [['sink', false], ['storey', false]]);
    const all = optionsOf([mark('cross', 39, 51, 42, 89)], find, storey);
    assert.equal(new Set(all.map((o) => o.guid)).size, all.length);
  });
});
