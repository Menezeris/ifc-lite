/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import type { DrawingPlacement } from '@ifc-lite/drawing-underlay';
import { useViewerStore } from '../store/index.js';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { aimUnderlayBox } from './underlayBox.js';

const plan = (storeyZ: number): DrawingPlacement => ({
  version: 1, storeyGuid: `G${storeyZ}`, storeyZ, page: 1, pageSize: [100, 50], affine: [0.1, 0, 0, 0, 0.1, 0], calibration: [],
  opacity: 0.7, visible: true, discipline: null, calibratedAt: null,
});
const section: DrawingPlacement = { ...plan(0), plane: { origin: [0, 0, -50], u: [1, 0, 0], v: [0, 0, 1] } };

function scene(triangles: number, placements: Record<string, DrawingPlacement>) {
  useViewerStore.setState({
    models: new Map([['m', { id: 'm', geometryResult: { meshes: [], totalTriangles: triangles, totalVertices: 0 } }]]) as never,
    underlayDrawings: new Map(Object.entries(placements).map(([id, placement]) => [id, { id, name: id, pdfUrl: '', placement }])) as never,
  });
  useAimUnderlays3d.setState({ hidden: false, overrides: Object.fromEntries(Object.keys(placements).map((id) => [id, { visible: true }])) });
}

const initial = useViewerStore.getState();
afterEach(() => {
  useViewerStore.setState({ models: initial.models, underlayDrawings: initial.underlayDrawings });
  useAimUnderlays3d.setState({ hidden: true, overrides: {} });
});

describe('camera box of the drawings (AIM D-303)', () => {
  it('a model of storeys only is framed by its plans, not by the far reaching sections', () => {
    scene(0, { a: plan(0), b: plan(13.4), s: section });
    const box = aimUnderlayBox()!;
    assert.deepEqual([box.min.x, box.max.x, box.min.z], [0, 10, -5]);
    assert.ok(box.min.y > -0.01 && Math.abs(box.max.y - 13.45) < 1e-9);
  });

  it('a model with geometry, and drawings turned off, keep the usual framing', () => {
    scene(12, { a: plan(0) });
    assert.equal(aimUnderlayBox(), null);
    scene(0, { a: plan(0) });
    useAimUnderlays3d.setState({ hidden: true });
    assert.equal(aimUnderlayBox(), null);
  });
});
