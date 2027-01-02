/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { handleDocLabelsMessage, MAX_LABELS, useAimDocLabelsStore } from './docLabels.js';

const show = (labels: unknown, over: Record<string, unknown> = {}) =>
  handleDocLabelsMessage({ source: 'aim-bridge', type: 'DOCUMENT_LABELS_SHOW', documentId: 'doc', linked: 7, labels, ...over });

describe('marks without an element (AIM D-536)', () => {
  it('takes only its own message', () => {
    assert.equal(handleDocLabelsMessage({ source: 'other', type: 'DOCUMENT_LABELS_SHOW' }), false);
    assert.equal(handleDocLabelsMessage({ source: 'aim-bridge', type: 'DOCUMENT_LINKS' }), false);
    assert.equal(handleDocLabelsMessage(null), false);
  });

  it('keeps the position of the host list when a broken box is left out', () => {
    assert.equal(show([{ page: 1, x: 2, y: 0, w: 0.1, h: 0.1 }, { page: 0, x: 0, y: 0, w: 1, h: 1 }, { page: 2, x: -0.1, y: 0.5, w: 0.2, h: 0.1, text: 'VT 03', picked: true }]), true);
    const shown = useAimDocLabelsStore.getState().shown;
    assert.equal(shown?.linked, 7);
    assert.deepEqual(shown?.labels.map(({ page, index, text, picked, x }) => ({ page, index, text, picked, x })), [{ page: 2, index: 2, text: 'VT 03', picked: true, x: 0 }]);
  });

  it('ends with the window of the host, and draws no more than the limit', () => {
    show(Array(MAX_LABELS + 5).fill({ page: 1, x: 0.1, y: 0.1, w: 0.1, h: 0.1 }));
    assert.equal(useAimDocLabelsStore.getState().shown?.labels.length, MAX_LABELS);
    show(null);
    assert.equal(useAimDocLabelsStore.getState().shown, null);
  });
});
