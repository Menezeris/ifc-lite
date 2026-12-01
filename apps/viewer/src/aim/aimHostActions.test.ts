/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOST_ACTIONS, hostActionMessage, isHostAction, parseHostActions, sendHostAction, setHostActionPost, setHostActions,
  useAimHostActions, type HostActionMessage,
} from './aimHostActions.js';

describe('HOST_ACTION (AIM D-236)', () => {
  it('carries exactly the four actions and nothing else', () => {
    assert.deepEqual([...HOST_ACTIONS], ['models', 'import', 'versions', 'load_last']);
    for (const action of HOST_ACTIONS) {
      assert.deepEqual(hostActionMessage(action), { source: 'aim-bridge', type: 'HOST_ACTION', action });
    }
    assert.equal(isHostAction('delete'), false);
    assert.equal(isHostAction(undefined), false);
  });

  it('keeps only known actions the host announced', () => {
    assert.deepEqual(parseHostActions({ source: 'aim-bridge', type: 'HOST_ACTIONS', actions: ['load_last', 'x', 'models'] }), ['models', 'load_last']);
    assert.equal(parseHostActions({ source: 'other', type: 'HOST_ACTIONS', actions: ['models'] }), null);
    assert.equal(parseHostActions({ source: 'aim-bridge', type: 'HOST_ACTIONS', actions: 'models' }), null);
  });

  it('sends only announced actions while the bridge is connected', () => {
    const sent: HostActionMessage[] = [];
    setHostActionPost((m) => sent.push(m));
    setHostActions(['models', 'import']);
    sendHostAction('import');
    sendHostAction('versions');
    assert.deepEqual(sent.map((m) => m.action), ['import']);
    setHostActionPost(null);
    assert.deepEqual(useAimHostActions.getState().actions, []);
    sendHostAction('models');
    assert.equal(sent.length, 1);
  });
});
