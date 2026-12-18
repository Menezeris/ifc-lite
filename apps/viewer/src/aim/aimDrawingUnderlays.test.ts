/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Náš podklad v upstream 2D výkrese (aimDrawingUnderlays.ts): ktoré podklady patria k výkresu a kde sú ich rohy.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDrawingPlacement, similarityFromAnchor } from '@ifc-lite/drawing-underlay';
import type { SectionPlaneConfig } from '@ifc-lite/drawing-2d';
import type { UnderlayDrawing } from '@/store';
import { underlayCorners2d, underlaysFor2d } from './aimDrawingUnderlays';

const affine = similarityFromAnchor({ page: { x: 0, y: 0 }, model: { x: 0, y: 0 } }, 0.01, 0);
const at = (storeyZ: number, extra: object = {}) =>
  ({ ...createDrawingPlacement({ storeyGuid: `S${storeyZ}`, storeyZ, page: 1, pageSize: [100, 50], affine, calibration: [] }), ...extra });
const drawing = (id: string, placement: UnderlayDrawing['placement']): UnderlayDrawing => ({ id, name: id, pdfUrl: `${id}.pdf`, placement });
const zero = { x: 0, y: 0, z: 0 };
const plan = (position: number, extra: Partial<SectionPlaneConfig> = {}): SectionPlaneConfig => ({ axis: 'y', position, flipped: false, ...extra });

const drawings = [
  drawing('ground', at(0)),
  drawing('first', at(3)),
  drawing('section', at(0, { plane: { origin: [0, 0, 0] } })),
  drawing('unplaced', null),
];
const allOn = { ground: { visible: true }, first: { visible: true }, section: { visible: true }, unplaced: { visible: true } };

describe('underlaysFor2d', () => {
  it('a plan cut gets the eye-on floor plan of the storey below it', () => {
    assert.deepEqual(underlaysFor2d(drawings, allOn, plan(1.2), zero).map((u) => u.id), ['ground']);
    assert.deepEqual(underlaysFor2d(drawings, allOn, plan(4.2), zero).map((u) => u.id), ['first']);
  });

  it('an underlay with its eye off is not drawn', () => {
    assert.deepEqual(underlaysFor2d(drawings, { first: { visible: true } }, plan(1.2), zero), []);
  });

  it('the cut is in the viewer frame: the frame offset moves it into IFC heights', () => {
    assert.deepEqual(underlaysFor2d(drawings, allOn, plan(-1.8), { x: 0, y: 3, z: 0 }).map((u) => u.id), ['ground']);
  });

  it('takes the session opacity over the saved one and skips fully transparent ones', () => {
    assert.equal(underlaysFor2d(drawings, { ground: { visible: true, opacity: 0.3 } }, plan(1.2), zero)[0].opacity, 0.3);
    assert.deepEqual(underlaysFor2d(drawings, { ground: { visible: true, opacity: 0 } }, plan(1.2), zero), []);
  });

  it('vertical drawings and custom planes get none', () => {
    assert.deepEqual(underlaysFor2d(drawings, allOn, { axis: 'x', position: 0, flipped: false }, zero), []);
    const custom = plan(1.2, { customPlane: { normal: zero, distance: 0, origin: zero, tangent: zero, bitangent: zero } as never });
    assert.deepEqual(underlaysFor2d(drawings, allOn, custom, zero), []);
  });
});

describe('underlayCorners2d', () => {
  it('maps the page corners top-left, top-right, bottom-right, bottom-left into drawing space', () => {
    const corners = underlayCorners2d(at(0), zero, plan(1.2))!;
    const r = (n: number) => Math.round(n * 100) / 100 + 0; // + 0 turns -0 into 0
    const round = corners.map((p) => [r(p.x), r(p.y)]);
    // IFC y up -> viewer z = -y -> plan drawing (x, z)
    assert.deepEqual(round, [[0, -0.5], [1, -0.5], [1, 0], [0, 0]]);
  });
});
