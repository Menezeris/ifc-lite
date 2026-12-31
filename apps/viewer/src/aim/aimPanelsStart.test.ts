/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import '@/test/setup-dom.js';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { useViewerStore } from '@/store';
import { setAimUiProfileForTest } from './aimUiProfile.js';
import { applyAimUiDefaults } from './aimUiDefaults.js';
import { startPanelsClosed } from './aimPanelsStart.js';

describe('side panels at the start in AIM (D-454)', () => {
  let stop: (() => void) | undefined;
  const open = () => useViewerStore.setState({ leftPanelCollapsed: false, sidebarMode: 'expanded', isMobile: false });
  /** The page is loaded again: upstream's own start, then ours. */
  const reload = () => { stop?.(); open(); stop = startPanelsClosed(); };
  const hierarchyOpen = () => !useViewerStore.getState().leftPanelCollapsed;

  beforeEach(() => { localStorage.clear(); open(); });
  afterEach(() => { stop?.(); stop = undefined; setAimUiProfileForTest(null); });

  it('the hierarchy starts closed each time, also after the person left it open (#242)', () => {
    localStorage.setItem('ifc-lite-aim-hierarchy', 'open');
    reload();
    assert.equal(hierarchyOpen(), false);
    useViewerStore.getState().setLeftPanelCollapsed(false);
    assert.equal(hierarchyOpen(), true, 'the icon still opens it for the page');
    reload();
    assert.equal(hierarchyOpen(), false);
  });

  it('closes the right column the first time only, then it is upstream that remembers it', () => {
    reload();
    assert.equal(useViewerStore.getState().sidebarMode, 'collapsed');
    reload();
    assert.equal(useViewerStore.getState().sidebarMode, 'expanded', 'what the person left is not touched');
  });

  // Last: the real start of the page never stops remembering.
  it('closes both in the AIM profile only', () => {
    setAimUiProfileForTest(false);
    applyAimUiDefaults();
    assert.equal(hierarchyOpen(), true, 'the standalone viewer starts as upstream does');

    setAimUiProfileForTest(true);
    applyAimUiDefaults();
    assert.equal(hierarchyOpen(), false);
    assert.equal(useViewerStore.getState().sidebarMode, 'collapsed');
  });
});
