/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Doors and high windows of the clean plan (AIM D-488): which get a symbol, where a window's opening is, how many cuts. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { MeshData } from '@ifc-lite/geometry';
import { doorSymbols, highWindow, inFrame, windowCuts } from './plan2dOpenings.js';

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** A closed box, turned about the vertical by `turn`, with its placement unless `bare`. */
function block(expressId: number, ifcType: string, size: [number, number, number], low: number, turn = 0, bare = false): MeshData {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const positions: number[] = [];
  for (let i = 0; i < 8; i++) {
    const [x, y, z] = [(i & 1) * size[0], low + ((i >> 1) & 1) * size[1], (i >> 2) * size[2]];
    positions.push(c * x + s * z, y, -s * x + c * z);
  }
  const indices = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
  return {
    expressId, ifcType, positions: new Float32Array(positions), normals: new Float32Array(24), indices: new Uint32Array(indices), color: [1, 1, 1, 1],
    ...(bare ? {} : { localToWorld: turn === 0 ? IDENTITY : [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1] }),
  };
}

describe('doors', () => {
  it('get a leaf and an arc only where the model states how they open and where they stand', async () => {
    const doors = [block(1, 'IfcDoor', [0.9, 2, 0.1], 0), block(2, 'IfcDoor', [0.9, 2, 0.1], 0), block(3, 'IfcDoor', [0.9, 2, 0.1], 0, 0, true)];
    const lines = await doorSymbols(doors, 1, (id) => (id === 2 ? null : 'SINGLE_SWING_LEFT'));
    assert.deepEqual([...new Set(lines.map((l) => l.id))], [1]);
    assert.ok(lines.length > 3 && lines.every((l) => l.kind === 'symbol'));
    // The leaf swings a door's width out of the wall.
    const out = Math.max(...lines.map((l) => Math.max(Math.abs(l.a.y), Math.abs(l.b.y))));
    assert.ok(out > 0.8 && out < 1.1, `${out}`);
    assert.deepEqual(await doorSymbols(doors, 1, () => null), []);
    assert.deepEqual(await doorSymbols(doors, 1, () => 'FOLDING_TO_LEFT'), []);
  });
});

describe('windows above the cut', () => {
  it('the opening follows a turned window across the whole wall', () => {
    const w = highWindow([block(5, 'IfcWindow', [1.2, 0.6, 0.1], 1.8, Math.PI / 4)])!;
    assert.ok(Math.abs(w.low - 1.8) < 1e-5 && Math.abs(w.high - 2.4) < 1e-5);
    const [a, b, c] = w.frame;
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - 1.3) < 1e-5);
    assert.ok(Math.abs(Math.hypot(c.x - b.x, c.y - b.y) - 1.3) < 1e-5);
    assert.ok(inFrame(w.frame, { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 }));
    assert.ok(!inFrame(w.frame, { x: 5, y: 5 }));
  });
  it('a window without its placement lies along its longer side, one in a roof has no opening in a wall', () => {
    const w = highWindow([block(5, 'IfcWindow', [0.1, 0.6, 1.2], 1.8, 0, true)])!;
    assert.ok(Math.abs(Math.max(...w.frame.map((p) => p.y)) - 1.25) < 1e-5);
    assert.equal(highWindow([block(6, 'IfcWindow', [1, 0.7, 0.9], 2)]), null);
  });
  it('shares one cut between windows of one height and goes through the glass of every other', () => {
    const at = (id: number, low: number, high: number) => ({ id, low, high, frame: [] });
    const cuts = windowCuts([at(1, 1.8, 2.4), at(2, 1.9, 2.5), at(3, 2.6, 3)]);
    assert.deepEqual(cuts.map((c) => c.windows.map((w) => w.id)), [[1, 2], [3]]);
    for (const c of cuts) for (const w of c.windows) assert.ok(c.y > w.low && c.y < w.high);
  });
});
