/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SOURCE } from './bridge-core.js';
import { buildPassportRequest, isPassportResult } from './digitize-protocol.js';

describe('most Digitalizácie (AIM D-292 F1)', () => {
  it('žiadosť nesie zdroj, typ, id, akciu a payload', () => {
    assert.deepEqual(buildPassportRequest('p1', 'confirm', { document_id: 'd' }), {
      source: SOURCE, type: 'PASSPORT_REQUEST', id: 'p1', action: 'confirm', payload: { document_id: 'd' },
    });
  });

  it('odpoveď hosta: len správny tvar', () => {
    assert.equal(isPassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: 'p1', ok: true, data: {} }), true);
    assert.equal(isPassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: 'p1', ok: false, error: 'x', code: 'level_too_low' }), true);
    assert.equal(isPassportResult({ source: 'other', type: 'PASSPORT_RESULT', id: 'p1', ok: true }), false);
    assert.equal(isPassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: '', ok: true }), false);
    assert.equal(isPassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: 'p1', ok: 'yes' }), false);
    assert.equal(isPassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: 'p1', ok: false, code: 7 }), false);
  });
});
