/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isViewMessage } from './view-protocol.js';
import { SOURCE } from './bridge-protocol.js';
import { useCapturePinsStore } from './capturePinsStore.js';

describe('pins of photos from the connector (AIM #243)', () => {
  it('SET_PHOTO_PINS passes only with a boolean show', () => {
    assert.equal(isViewMessage({ source: SOURCE, type: 'SET_PHOTO_PINS', show: true }), true);
    assert.equal(isViewMessage({ source: SOURCE, type: 'SET_PHOTO_PINS', show: 'off' }), false);
    assert.equal(isViewMessage({ source: SOURCE, type: 'SET_PHOTO_PINS' }), false);
  });

  it('the switch is the one of the list of records', () => {
    useCapturePinsStore.getState().setVisible(true);
    assert.equal(useCapturePinsStore.getState().visible, true);
    useCapturePinsStore.getState().setVisible(false);
    assert.equal(useCapturePinsStore.getState().visible, false);
  });
});
