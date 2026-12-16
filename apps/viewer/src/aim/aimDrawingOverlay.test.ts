/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { aimDrawingDisplay } from './aimDrawingOverlay.js';

describe('aimDrawingDisplay (AIM, no drawing over the 3D cut)', () => {
  it('turns the 3D overlay off inside the AIM host and keeps the other options', () => {
    const out = aimDrawingDisplay({ show3DOverlay: true, scale: 100 }, true);
    assert.deepEqual(out, { show3DOverlay: false, scale: 100 });
  });

  it('leaves the standalone viewer on the upstream default', () => {
    const opts = { show3DOverlay: true, scale: 100 };
    assert.equal(aimDrawingDisplay(opts, false), opts);
  });

  it('returns the same object when the overlay is already off', () => {
    const opts = { show3DOverlay: false, scale: 50 };
    assert.equal(aimDrawingDisplay(opts, true), opts);
  });
});
