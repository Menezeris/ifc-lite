/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** A drawing opened before the models and its underlay (AIM D-305): models wait for it, its underlay turns on later. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { useViewerStore } from '../store/index.js';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { handleDocumentMessage, wireDocumentEvents } from './docBridge.js';
import { docFirst } from './docFirst.js';
import type { InboundMessage } from './bridge-protocol.js';

const send = (msg: Record<string, unknown>) => handleDocumentMessage({ source: 'aim-host', ...msg } as unknown as InboundMessage);

describe('DOCUMENT_OPEN before the models', () => {
  it('holds the model parse until the document is drawn or closed, and turns its underlay on when it comes', async () => {
    wireDocumentEvents(() => {}, () => {});
    send({ type: 'DOCUMENTS_LOAD', documents: [{ documentId: 'd1', name: '1NP', kind: 'drawing', url: 'a.pdf' }] });
    useAimUnderlays3d.getState().setShown(false);
    send({ type: 'DOCUMENT_OPEN', documentId: 'd1' });
    assert.equal(useViewerStore.getState().activeDocTabId, 'd1');

    let released = false;
    const waiting = docFirst.settled().then(() => { released = true; });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(released, false);

    const K = (0.0254 / 72) * 100;
    send({
      type: 'UNDERLAYS_LOAD',
      drawings: [{ documentId: 'd1', name: '1NP', pdfUrl: 'a.pdf', georefV2: { calibrations: [{
        page: 1, page_size: [1190, 842], affine: [K, 0, -2, 0, K, -1], plane: { origin: [0, 5, 0], u: [1, 0, 0], v: [0, 0, 1] },
        opacity: 0.6, visible: true, source: 'auto',
      }] } }],
    });
    assert.equal(useAimUnderlays3d.getState().hidden, false);

    useViewerStore.getState().closeDocTab('d1');
    await waiting;
    assert.equal(released, true);
  });
});
