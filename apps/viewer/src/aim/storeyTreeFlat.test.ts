/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { modelLabel, rememberModelLabel } from './storeyTreeFlat.js';

describe('mená modelov z registra (Samuel 20. 12.)', () => {
  it('hash #label dá meno, bez neho ostane názov súboru', () => {
    rememberModelLabel(new URL('https://x.test/ifc/569b.ifc#label=PASSPORT%2002'), '569b.ifc');
    assert.equal(modelLabel('569b.ifc'), 'PASSPORT 02');
    rememberModelLabel(new URL('https://x.test/ifc/ASR.ifc'), 'ASR.ifc');
    assert.equal(modelLabel('ASR.ifc'), 'ASR.ifc');
  });
});
