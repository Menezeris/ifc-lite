/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { modelKey, modelLabel, rememberModelLabel } from './storeyTreeFlat.js';

describe('mená modelov z registra (Samuel 20. 12.)', () => {
  it('hash #label dá meno, bez neho ostane názov súboru', () => {
    rememberModelLabel(new URL('https://x.test/ifc/569b.ifc#label=PASSPORT%2002'), '569b.ifc');
    assert.equal(modelLabel('569b.ifc'), 'PASSPORT 02');
    rememberModelLabel(new URL('https://x.test/ifc/ASR.ifc'), 'ASR.ifc');
    assert.equal(modelLabel('ASR.ifc'), 'ASR.ifc');
  });

  it('model s menom podľa konvencie sa pozná podľa kľúča, starší host podľa mena (AIM D-340)', () => {
    rememberModelLabel(new URL('https://x.test/ifc/77aa.ifc#label=XXX-ZZ-M3-A-0001&model=PASSPORT'), '77aa.ifc');
    assert.equal(modelLabel('77aa.ifc'), 'XXX-ZZ-M3-A-0001');
    assert.equal(modelKey('77aa.ifc'), 'PASSPORT');
    rememberModelLabel(new URL('https://x.test/ifc/88bb.ifc#label=PASSPORT%2002'), '88bb.ifc');
    assert.equal(modelKey('88bb.ifc'), 'PASSPORT 02');
    assert.equal(modelKey('unknown.ifc'), 'unknown.ifc');
  });
});
