/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The vertical axis of a scan (AIM D-345), on made-up rooms: floor, ceiling and four walls, turned in plan. */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import { guessUpAxis } from './scanUpAxis.js';
import type { ScanUpAxis } from './scanPlacement.js';

function room(length: number, width: number, height: number, up: ScanUpAxis, turned = 0.2) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const areas = [length * width, length * width, length * height, length * height, width * height, width * height];
  const all = areas.reduce((a, b) => a + b, 0);
  const count = 20_000;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    let side = 0;
    for (let r = random() * all; side < 5 && r > areas[side]; side++) r -= areas[side];
    const u = random() * length, v = random() * width, h = random() * height;
    const [a, b, c] = [[u, v, 0], [u, v, height], [u, 0, h], [u, width, h], [0, v, h], [length, v, h]][side];
    const e = a * Math.cos(turned) - b * Math.sin(turned), n = a * Math.sin(turned) + b * Math.cos(turned), t = c + random() * 0.03;
    // File axes, then the decoded ones: X, Z, -Y.
    const [fx, fy, fz] = up === 'z' ? [e, n, t] : [e, t, -n];
    positions.set([fx, fz, -fy], i * 3);
  }
  return { positions, count };
}

it('stands a phone scan of a room up', () => {
  assert.equal(guessUpAxis(room(5.4, 3.45, 2.6, 'y')), 'y');
});

it('leaves an upright scan alone: a room, a narrow corridor, a hall', () => {
  assert.equal(guessUpAxis(room(5.4, 3.45, 2.6, 'z')), 'z');
  assert.equal(guessUpAxis(room(12, 1.8, 2.8, 'z', 0)), 'z');
  assert.equal(guessUpAxis(room(30, 18, 7, 'z')), 'z');
});

it('leaves a scan narrower than high alone when its walls do not lie like a floor', () => {
  assert.equal(guessUpAxis(room(8, 2.4, 3.6, 'z', 0.5)), 'z');
});

it('says nothing about a few points or none', () => {
  assert.equal(guessUpAxis(null), 'z');
  assert.equal(guessUpAxis({ positions: new Float32Array(30), count: 10 }), 'z');
});
