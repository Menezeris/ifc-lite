/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Drawing2DGenerator, createSectionConfig } from '@ifc-lite/drawing-2d';
import type { MeshData } from '@ifc-lite/geometry';
import { fittingOutlines, footprints, isFitting, wallFaces } from './plan2dOutlines.js';

const SEGMENTS = 24;
/** A bowl whose rim lies lower than its middle, so its own surface covers the rim. */
function dome(ifcType: string): MeshData {
  const positions = [0, 0.5, 0];
  const indices: number[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const a = (i / SEGMENTS) * 2 * Math.PI;
    positions.push(Math.cos(a), 0.3, Math.sin(a));
    indices.push(0, ((i + 1) % SEGMENTS) + 1, i + 1);
  }
  return { expressId: 7, ifcType, positions: new Float32Array(positions), normals: new Float32Array(positions.length), indices: new Uint32Array(indices), color: [1, 1, 1, 1] };
}
const ring = Float32Array.from({ length: SEGMENTS * 2 }, (_, i) => (i % 2 ? Math.sin : Math.cos)((Math.floor(i / 2) / SEGMENTS) * 2 * Math.PI));

async function visibleEdges(ifcType: string, calls: string[] = []): Promise<number> {
  const outlineProvider = fittingOutlines(() => {
    calls.push(ifcType);
    return { axisMin: 0.3, axisMax: 0.5, contourCount: 1, contour: () => ring, free: () => {} };
  });
  const drawing = await new Drawing2DGenerator().generate([dome(ifcType)],
    createSectionConfig('y', 1, { projectionDepth: 2, projectionBelowDepth: 2, projectionAboveDepth: 0, clipProjectionBands: true }),
    { includeHiddenLines: true, useGPU: false, mergeLines: false, outlineProvider });
  return drawing.lines.filter((l) => l.visibility === 'visible')
    .reduce((sum, { line }) => sum + Math.hypot(line.end.x - line.start.x, line.end.y - line.start.y), 0);
}

describe('outlines of fittings in the plan', () => {
  it('takes furniture and sanitary ware as fittings, parts of the building not', () => {
    for (const t of ['IfcSanitaryTerminal', 'IfcFurniture', 'IfcFlowTerminal', 'IfcDiscreteAccessory', 'IfcRailing']) assert.equal(isFitting(t), true, t);
    for (const t of ['IfcWallStandardCase', 'IfcStairFlight', 'IfcSlab', 'IfcBuildingElementProxy', undefined]) assert.equal(isFitting(t), false, String(t));
  });

  it('draws the whole outline of a basin, nothing of it hidden by the basin', async () => {
    const whole = 2 * SEGMENTS * Math.sin(Math.PI / SEGMENTS);
    const calls: string[] = [];
    assert.ok(Math.abs(await visibleEdges('IfcSanitaryTerminal', calls) - whole) < 0.01);
    assert.deepEqual(calls, ['IfcSanitaryTerminal']);
  });

  it('leaves a stair its own edges', async () => {
    const calls: string[] = [];
    await visibleEdges('IfcStairFlight', calls);
    assert.deepEqual(calls, []);
  });

  it('the footprint of an element is made of all its meshes, once', () => {
    let [listed, made] = [0, 0];
    const of = footprints(() => { listed++; return [dome('IfcSlab'), dome('IfcSlab'), { ...dome('IfcSlab'), expressId: 8 }]; },
      (low, high) => low <= 0.5 && high >= 1, () => { made++; return { axisMin: 0, axisMax: 1, contourCount: 1, contour: () => new Float32Array([0, 1, 2, 3, 4, 5]), free: () => {} }; });
    assert.deepEqual(of(7)[1], [{ x: 0, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 5 }]);
    of(7);
    assert.deepEqual([listed, made, of(9).length], [1, 2, 0]);
  });

  it('what is not in this plan has no footprint in it', () => {
    const of = (low: number) => footprints(() => [dome('IfcSlab')], (from) => from < 1, () => ({ axisMin: low, axisMax: low + 1, contourCount: 1, contour: () => ring, free: () => {} }))(7).length;
    assert.deepEqual([of(0), of(3)], [1, 0]);
  });

  it('the faces of a wall run on over the cut, those of a parapet do not', () => {
    const faces = (high: number) => wallFaces([dome('IfcWall')], 1, () => ({ axisMin: 0, axisMax: high, contourCount: 1, contour: () => new Float32Array([0, 0, 2, 0, 2, 1]), free: () => {} }));
    assert.deepEqual(faces(3).map((l) => [l.id, l.a.x, l.b.x, l.kind]), [[7, 0, 2, 'opening'], [7, 2, 2, 'opening'], [7, 2, 0, 'opening']]);
    assert.deepEqual(faces(1), []);
  });
});
