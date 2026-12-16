/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { handleEditAllowed, parseEditAllowed } from './aimEditGate';
import { isAimEditAllowed, isAimRailHidden, setAimEditAllowed, setAimUiProfileForTest, subscribeAimEditAllowed } from './aimUiProfile';

afterEach(() => {
  setAimUiProfileForTest(null);
  setAimEditAllowed(false);
});

it('reads only an EDIT_ALLOWED message of the AIM bridge with a boolean (AIM D-291 point 16)', () => {
  assert.equal(parseEditAllowed({ source: 'aim-bridge', type: 'EDIT_ALLOWED', allowed: true }), true);
  assert.equal(parseEditAllowed({ source: 'aim-bridge', type: 'EDIT_ALLOWED', allowed: false }), false);
  assert.equal(parseEditAllowed({ source: 'aim-bridge', type: 'EDIT_ALLOWED', allowed: 'yes' }), null);
  assert.equal(parseEditAllowed({ source: 'other', type: 'EDIT_ALLOWED', allowed: true }), null);
  assert.equal(parseEditAllowed({ source: 'aim-bridge', type: 'HOST_ACTIONS', actions: [] }), null);
  assert.equal(parseEditAllowed(null), null);
});

it('applies the message and tells the listeners once per change', () => {
  let calls = 0;
  const stop = subscribeAimEditAllowed(() => calls++);
  assert.equal(handleEditAllowed({ source: 'aim-bridge', type: 'EDIT_ALLOWED', allowed: true }), true);
  assert.equal(isAimEditAllowed(), true);
  handleEditAllowed({ source: 'aim-bridge', type: 'EDIT_ALLOWED', allowed: true });
  assert.equal(calls, 1, 'the same value again changes nothing');
  assert.equal(handleEditAllowed({ source: 'aim-bridge', type: 'MODELS_SET', urls: [] }), false);
  stop();
  setAimEditAllowed(false);
  assert.equal(calls, 1, 'no call after unsubscribe');
});

it('keeps the edit panels out of the rail in AIM until edits are allowed', () => {
  setAimUiProfileForTest(true);
  assert.equal(isAimRailHidden('changeSets'), true);
  assert.equal(isAimRailHidden('placement'), true);
  assert.equal(isAimRailHidden('hierarchy'), false);
  setAimEditAllowed(true);
  assert.equal(isAimRailHidden('changeSets'), false);
  setAimUiProfileForTest(false);
  setAimEditAllowed(false);
  assert.equal(isAimRailHidden('changeSets'), false, 'outside AIM nothing is hidden');
});
