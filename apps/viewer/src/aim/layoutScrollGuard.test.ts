/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { shouldUndoScroll } from './layoutScrollGuard.js';

describe('layoutScrollGuard', () => {
  it('undoes a scroll only of a box hidden in both axes', () => {
    assert.equal(shouldUndoScroll('hidden', 'hidden'), true);
    assert.equal(shouldUndoScroll('hidden', 'auto'), false);
    assert.equal(shouldUndoScroll('auto', 'hidden'), false);
    assert.equal(shouldUndoScroll('visible', 'visible'), false);
    assert.equal(shouldUndoScroll('clip', 'clip'), false);
  });
});
