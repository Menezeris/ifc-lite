/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { useViewerStore } from '@/store';
import { applyPanels } from './aimPanels.js';

describe('applyPanels: vlastnosti v úzkom okne (AIM D-475)', () => {
  const closeProperties = (isMobile: boolean) => {
    const issues: string[] = [];
    useViewerStore.setState({ isMobile, rightPanelCollapsed: false, sidebarMode: 'expanded', sidebarActivePanel: 'properties' });
    applyPanels({ properties: 'close' }, (text) => issues.push(text));
    return { collapsed: useViewerStore.getState().rightPanelCollapsed, issues };
  };

  it('zavretie skryje vysúvací panel zdola', () => {
    assert.deepEqual(closeProperties(true), { collapsed: true, issues: [] });
  });

  it('na šírku sa vysúvacieho panela nedotkne', () => {
    assert.deepEqual(closeProperties(false), { collapsed: false, issues: [] });
  });
});
