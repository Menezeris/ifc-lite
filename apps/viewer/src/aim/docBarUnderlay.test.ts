/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { docBarUnderlayMode, placeTargetStorey } from './docBarUnderlay.js';

describe('document bar: underlay switch or place in model (Samuel 16 Dec)', () => {
  it('a placed drawing gets the 3D switch', () => {
    assert.equal(docBarUnderlayMode({ docId: 'd1', kind: 'drawing', placed: true }), 'toggle');
  });
  it('a host PDF that is not placed yet gets "Umiestniť do modelu"', () => {
    assert.equal(docBarUnderlayMode({ docId: 'd1', kind: 'document', placed: false }), 'place');
  });
  it('images and local files get nothing to place', () => {
    assert.equal(docBarUnderlayMode({ docId: 'd1', kind: 'image', placed: false }), null);
    assert.equal(docBarUnderlayMode({ docId: 'local:x', kind: 'document', placed: false }), null);
    assert.equal(docBarUnderlayMode({ docId: 'd1', kind: undefined, placed: true }), null);
  });
  it('calibration goes to the document storey, else the first loaded storey', () => {
    const storeys = [{ guid: 'a', name: '1NP' }, { guid: 'b', name: '2NP' }];
    assert.equal(placeTargetStorey('b', storeys)?.name, '2NP');
    assert.equal(placeTargetStorey(null, storeys)?.name, '1NP');
    assert.equal(placeTargetStorey('x', []), null);
  });
});
