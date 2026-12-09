/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isAimEmbedded } from './aimEmbedded.js';

const g = globalThis as { window?: unknown };
const saved = g.window;

afterEach(() => {
  g.window = saved;
});

describe('isAimEmbedded (AIM D-261)', () => {
  it('is false on its own page and without a window', () => {
    const own: { parent?: unknown } = {};
    own.parent = own;
    g.window = own;
    assert.equal(isAimEmbedded(), false);
    g.window = undefined;
    assert.equal(isAimEmbedded(), false);
  });

  it('is true in a frame of the host', () => {
    g.window = { parent: {} };
    assert.equal(isAimEmbedded(), true);
  });
});
