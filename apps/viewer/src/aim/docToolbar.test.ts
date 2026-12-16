/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { docButtonClass } from './docToolbar.js';

describe('document bar buttons share one look (Samuel 16 Dec)', () => {
  it('every state keeps the same height, padding and text size', () => {
    for (const state of ['idle', 'on', 'busy'] as const) {
      const c = docButtonClass(state);
      for (const token of ['h-6', 'px-2', 'text-2xs', 'rounded', 'border']) assert.ok(c.split(' ').includes(token), `${state}: ${token}`);
    }
  });

  it('a switch that is on is green, a running tool red, idle muted', () => {
    assert.match(docButtonClass('on'), /emerald/);
    assert.match(docButtonClass('busy'), /red/);
    assert.match(docButtonClass(), /text-muted-foreground/);
  });
});
