/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { neighbourSheet, orderedSheets, parsePackageSheets, replacedTabs } from './packageSheets.js';

const list = parsePackageSheets([
  { id: 'ts', name: '1 - Technická správa', sheet_type: 'document', proposed: 0 },
  { id: 'np2', name: 'D.1.1.02 - Pôdorys 2NP', sheet_type: 'plan', role: 'trace', proposed: 0 },
  { id: 'np1', name: 'D.1.1.01 - Pôdorys 1NP', sheet_type: 'plan', role: 'trace', proposed: 89 },
  { id: 'rez', name: 'D.1.1.05 - Rez A', sheet_type: 'section', role: 'reference', proposed: 0 },
  { bad: true },
]);

describe('package sheets (Samuel 24 Dec)', () => {
  it('offers drawings with proposals first and documents without a drawing last', () => {
    assert.deepEqual(orderedSheets(list).map((s) => s.id), ['np1', 'np2', 'rez', 'ts']);
  });
  it('steps to the previous and next drawing, null at the ends', () => {
    assert.equal(neighbourSheet(list, 'np1', 1), 'np2');
    assert.equal(neighbourSheet(list, 'np1', -1), null);
    assert.equal(neighbourSheet(list, 'ts', 1), null);
    assert.equal(neighbourSheet(list, 'unknown', 1), 'np1');
  });

  it('puts the picked drawing in the tab of the open one, without another tab (Samuel 24 Dec)', () => {
    const tab = (docId: string) => ({ docId, view: { page: 1, zoom: 1 } });
    const ids = (tabs: Array<{ docId: string }>) => tabs.map((t) => t.docId);
    assert.deepEqual(ids(replacedTabs([tab('a'), tab('1np'), tab('b')], '1np', tab('2np'))), ['a', '2np', 'b']);
    // the picked one was open already: one tab of it, where the open one was
    assert.deepEqual(ids(replacedTabs([tab('2np'), tab('a'), tab('1np')], '1np', tab('2np'))), ['a', '2np']);
    // nothing open to replace: a new tab at the end
    assert.deepEqual(ids(replacedTabs([tab('a')], null, tab('2np'))), ['a', '2np']);
    assert.deepEqual(ids(replacedTabs([tab('a')], 'gone', tab('2np'))), ['a', '2np']);
  });
});
