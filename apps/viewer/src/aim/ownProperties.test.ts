/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { useViewerStore } from '../store/index.js';
import { announcesProperties, announcesTree, sendProperties, sendTree, setHostActionPost, setHostActions } from './aimHostActions.js';
import { formFactorState } from '../test/form-factor-state.js';
import { foldPropertiesOfHost, openPropertiesSlot, showsViewerProperties } from './ownProperties.js';

const state = () => useViewerStore.getState();
const announce = (own: boolean) => setHostActions([], false, [], false, false, false, false, own);

describe('Properties of the host (AIM D-515)', () => {
  let sent: unknown[] = [];
  let stop = () => {};
  beforeEach(() => {
    sent = [];
    setHostActionPost((m) => sent.push(m));
    stop = foldPropertiesOfHost();
    state().showWorkspacePanel('properties');
  });
  afterEach(() => {
    stop();
    setHostActionPost(null);
  });

  it('reads the announcement', () => {
    assert.equal(announcesProperties({ actions: ['properties'] }), true);
    assert.equal(announcesProperties({ actions: ['models'] }), false);
  });

  it('keeps the viewer panel without one in the host', () => {
    announce(false);
    assert.equal(showsViewerProperties(state()), true);
    assert.equal(sendProperties(), false);
    assert.deepEqual(sent, []);
  });

  it('folds the open panel when the host announces its own, and asks the host for it', () => {
    announce(true);
    assert.equal(showsViewerProperties(state()), false);
    assert.equal(sendProperties(), true);
    assert.deepEqual(sent, [{ source: 'aim-bridge', type: 'HOST_ACTION', action: 'properties' }]);
  });

  it('does not fall back to Properties when another panel closes', () => {
    announce(true);
    state().showWorkspacePanel('bcf');
    assert.equal(state().sidebarMode, 'expanded');
    state().setBcfPanelVisible(false);
    assert.equal(showsViewerProperties(state()), false);
    assert.equal(state().sidebarMode, 'collapsed');
  });

  it('keeps the slot opened on purpose until it leaves the column', () => {
    announce(true);
    state().showWorkspacePanel('bcf');
    openPropertiesSlot();
    assert.equal(showsViewerProperties(state()), true);
    state().setSidebarMode('collapsed');
    state().showWorkspacePanel('properties');
    assert.equal(showsViewerProperties(state()), false);
  });

  it('does the same with the sheet of a phone', () => {
    useViewerStore.setState({ ...formFactorState(true) });
    try {
      announce(true);
      state().showWorkspacePanel('properties');
      assert.equal(state().rightPanelCollapsed, true);
      state().showWorkspacePanel('bcf');
      assert.equal(state().rightPanelCollapsed, false);
      openPropertiesSlot();
      assert.equal(state().rightPanelCollapsed, false);
      state().setRightPanelCollapsed(true);
      state().showWorkspacePanel('properties');
      assert.equal(state().rightPanelCollapsed, true);
    } finally {
      useViewerStore.setState({ ...formFactorState(false) });
    }
  });

  it('folds Hierarchy while the host has the tree, and asks the host for it in an order (AIM D-515)', () => {
    assert.equal(announcesTree({ actions: ['tree'] }), true);
    assert.equal(sendTree(), false);
    state().setLeftPanelCollapsed(false);
    setHostActions([], false, [], false, false, false, false, true, true);
    assert.equal(state().leftPanelCollapsed, true);
    state().setLeftPanelCollapsed(false); // a reset of the layout
    assert.equal(state().leftPanelCollapsed, true);
    assert.equal(sendTree(), true);
    assert.equal(sendTree('spatial'), true);
    assert.equal(sendTree('class'), true);
    assert.deepEqual(sent.map((m) => (m as { action: string }).action), ['tree', 'tree_space', 'tree_class']);
  });
});
