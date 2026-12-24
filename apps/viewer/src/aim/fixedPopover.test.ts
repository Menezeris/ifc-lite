/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { popoverBox } from './fixedPopover.js';

describe('popoverBox (24 Dec: the list of proposals was cut off in its bar)', () => {
  it('opens under the button and stays inside the window', () => {
    assert.deepEqual(popoverBox({ top: 100, bottom: 124, left: 900 }, 320, { width: 1000, height: 800 }), { top: 128, left: 672, maxHeight: 664 });
  });
  it('opens above when there is little room under the button', () => {
    assert.deepEqual(popoverBox({ top: 700, bottom: 724, left: 10 }, 320, { width: 1000, height: 800 }), { bottom: 104, left: 10, maxHeight: 688 });
  });
});
