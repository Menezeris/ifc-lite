/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOST_ACTIONS, announcedRegister, announcesDigitization, announcesElementHistory, announcesQrLabel, announcesQuickRecord, announcesRecordsGallery, hostActionMessage, isHostAction, parseHostActions, sendHostAction,
  sendDigitization, sendElementHistory, sendQrLabel, sendQuickRecord, sendRecordsGallery, sendRegisterAction, sendRegisterLists, setHostActionPost, setHostActions, useAimHostActions,
  type HostActionMessage,
} from './aimHostActions.js';
import { SOURCE } from './bridge-core.js';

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
    setHostActionPost((m) => sent.push(m as HostActionMessage));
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

describe('records gallery (AIM D-278)', () => {
  it('is announced separately from the Models buttons', () => {
    const data = { source: SOURCE, type: 'HOST_ACTIONS', actions: ['models', 'records_gallery'] };
    assert.deepStrictEqual(parseHostActions(data), ['models']);
    assert.strictEqual(announcesRecordsGallery(data), true);
    assert.strictEqual(announcesRecordsGallery({ actions: ['models'] }), false);
  });
  it('sends only when the host announced it', () => {
    const sent: unknown[] = [];
    setHostActionPost((m) => sent.push(m));
    setHostActions([], false);
    assert.strictEqual(sendRecordsGallery(), false);
    setHostActions([], true);
    assert.strictEqual(sendRecordsGallery(), true);
    assert.deepStrictEqual(sent, [{ source: SOURCE, type: 'HOST_ACTION', action: 'records_gallery' }]);
    setHostActionPost(null);
  });
});

describe('digitization of the passport model (Samuel 23 Dec)', () => {
  it('is announced separately and sent only when announced', () => {
    const data = { source: SOURCE, type: 'HOST_ACTIONS', actions: ['models', 'digitization'] };
    assert.deepStrictEqual(parseHostActions(data), ['models']);
    assert.strictEqual(announcesDigitization(data), true);
    assert.strictEqual(announcesDigitization({ actions: ['models'] }), false);
    const sent: unknown[] = [];
    setHostActionPost((m) => sent.push(m));
    setHostActions([], false, [], false);
    assert.strictEqual(sendDigitization(), false);
    setHostActions([], false, [], true);
    assert.strictEqual(sendDigitization(), true);
    assert.deepStrictEqual(sent, [{ source: SOURCE, type: 'HOST_ACTION', action: 'digitization' }]);
    setHostActionPost(null);
  });
});

describe('QR label of the selection (AIM D-323)', () => {
  it('is announced separately and sent only when announced', () => {
    const data = { source: SOURCE, type: 'HOST_ACTIONS', actions: ['models', 'qr_label'] };
    assert.deepStrictEqual(parseHostActions(data), ['models']);
    assert.strictEqual(announcesQrLabel(data), true);
    assert.strictEqual(announcesQrLabel({ actions: ['models'] }), false);
    const sent: unknown[] = [];
    setHostActionPost((m) => sent.push(m));
    setHostActions([]);
    assert.strictEqual(sendQrLabel(), false);
    setHostActions([], false, [], false, true);
    assert.strictEqual(sendQrLabel(), true);
    assert.deepStrictEqual(sent, [{ source: SOURCE, type: 'HOST_ACTION', action: 'qr_label' }]);
    setHostActionPost(null);
    assert.strictEqual(useAimHostActions.getState().qrLabel, false);
  });
});

describe('register beside the model (AIM D-291 point 15)', () => {
  it('reads the register actions of the announcement, not as Models buttons', () => {
    const data = { source: SOURCE, type: 'HOST_ACTIONS', actions: ['register_list', 'models', 'register_database', 'x'] };
    assert.deepStrictEqual(parseHostActions(data), ['models']);
    assert.deepStrictEqual(announcedRegister(data), ['register_database', 'register_list']);
    assert.deepStrictEqual(announcedRegister({ actions: 'register_files' }), []);
  });
  it('sends an action and a list only when the host announced them', () => {
    const sent: unknown[] = [];
    setHostActionPost((m) => sent.push(m));
    setHostActions([], false, ['register_database']);
    assert.strictEqual(sendRegisterAction('register_files'), false);
    assert.strictEqual(sendRegisterAction('register_database'), true);
    const lists = { lists: [{ name: 'Dvere', classes: ['IfcDoor'], groups: [], unreadable: 0, columns: [], by: [], sums: [] }], definitions: [] };
    assert.strictEqual(sendRegisterLists('register_list', lists), false);
    setHostActions([], false, ['register_list']);
    assert.strictEqual(sendRegisterLists('register_list', lists), true);
    assert.strictEqual(sendRegisterLists('register_lists', lists), false);
    assert.deepStrictEqual(sent, [
      { source: SOURCE, type: 'HOST_ACTION', action: 'register_database' },
      { source: SOURCE, type: 'HOST_ACTION', action: 'register_list', lists },
    ]);
    setHostActionPost(null);
    assert.deepStrictEqual(useAimHostActions.getState().register, []);
  });
});

describe('history of the selected element (AIM D-381)', () => {
  it('is announced separately and sent only when announced', () => {
    const data = { source: SOURCE, type: 'HOST_ACTIONS', actions: ['models', 'element_history'] };
    assert.deepStrictEqual(parseHostActions(data), ['models']);
    assert.strictEqual(announcesElementHistory(data), true);
    assert.strictEqual(announcesElementHistory({ actions: ['qr_label'] }), false);
    const sent: unknown[] = [];
    setHostActionPost((m) => sent.push(m));
    setHostActions([], false, [], false, true);
    assert.strictEqual(sendElementHistory(), false);
    setHostActions([], false, [], false, false, true);
    assert.strictEqual(sendElementHistory(), true);
    assert.deepStrictEqual(sent, [{ source: SOURCE, type: 'HOST_ACTION', action: 'element_history' }]);
    setHostActionPost(null);
    assert.strictEqual(useAimHostActions.getState().elementHistory, false);
  });
});

describe('Quick record of the selection (AIM D-404)', () => {
  it('is announced separately and sent only when announced', () => {
    const data = { source: SOURCE, type: 'HOST_ACTIONS', actions: ['models', 'quick_record'] };
    assert.deepStrictEqual(parseHostActions(data), ['models']);
    assert.strictEqual(announcesQuickRecord(data), true);
    assert.strictEqual(announcesQuickRecord({ actions: ['site_note'] }), false);
    const sent: unknown[] = [];
    setHostActionPost((m) => sent.push(m));
    setHostActions([], false, [], false, true, true);
    assert.strictEqual(sendQuickRecord(), false);
    setHostActions([], false, [], false, false, false, true);
    assert.strictEqual(sendQuickRecord(), true);
    assert.deepStrictEqual(sent, [{ source: SOURCE, type: 'HOST_ACTION', action: 'quick_record' }]);
    setHostActionPost(null);
    assert.strictEqual(useAimHostActions.getState().quickRecord, false);
  });
});
