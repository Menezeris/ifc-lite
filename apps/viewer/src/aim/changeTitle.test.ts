/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { changeTitle } from './changeTitle.js';

describe('changeTitle (AIM D-462)', () => {
  it('keeps the text of the form', () => {
    assert.equal(changeTitle('  priečka posunutá  ', [{ text: 'x' }], 'Prestavané'), 'priečka posunutá');
  });
  it('without a text takes what the marks say, each once', () => {
    assert.equal(changeTitle('', [{ text: 'zbúrané' }, { text: '' }, { text: 'zbúrané' }, { text: 'nové dvere' }], 'Prestavané'), 'zbúrané; nové dvere');
  });
  it('without any words it is the reason, never empty', () => {
    assert.equal(changeTitle(' ', [{}, { text: null }], 'Zlý model alebo výkres'), 'Zlý model alebo výkres');
  });
});
