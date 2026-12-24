/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** UI audit 24 Dec: in the AIM profile six panels are in sight, the others wait in More; nothing is lost. */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup, click, render } from '@/test/render';
import { readRailSurface } from '@/test/rail-surface.js';
import { fixtureModel, fixtureModels } from '@/test/store-fixture.js';
import { ActivityBar } from '@/components/viewer/sidebar/ActivityBar';
import { PanelGroupBrowser } from '@/components/viewer/ribbon/PanelGroupBrowser';
import { isPanelOffered } from '@/lib/panels/availability';
import { WORKSPACE_PANELS } from '@/lib/panels/registry';
import { useViewerStore } from '@/store';
import { AIM_MAIN_PANELS, setAimUiProfileForTest } from './aimUiProfile';

const offered = () => WORKSPACE_PANELS.map((panel) => panel.id).filter(isPanelOffered);

describe('panels in the AIM profile', () => {
  beforeEach(() => {
    setAimUiProfileForTest(true);
    useViewerStore.setState({ models: fixtureModels(fixtureModel('m')).models });
    useViewerStore.getState().resetSidebarLayout();
  });
  afterEach(() => {
    cleanup();
    setAimUiProfileForTest(null);
    useViewerStore.setState({ models: new Map() });
    useViewerStore.getState().showWorkspacePanel('properties');
  });

  it('names registered panels only', () => {
    const known = new Set<string>(WORKSPACE_PANELS.map((panel) => panel.id));
    for (const id of AIM_MAIN_PANELS) assert.ok(known.has(id), id);
  });

  it('keeps the main panels on the rail and every other offered one in More', () => {
    render(<ActivityBar />);
    const { where } = readRailSurface();
    for (const id of offered()) assert.equal(where.get(id), AIM_MAIN_PANELS.has(id) ? 'icon' : 'more', id);
  });

  it('shows an open less used panel on the rail', () => {
    useViewerStore.getState().showWorkspacePanel('cost');
    render(<ActivityBar />);
    assert.equal(readRailSurface().where.get('cost'), 'icon');
  });

  it('lists the main panels in the ribbon menu and the way to the others', () => {
    const container = render(<PanelGroupBrowser />);
    const trigger = container.querySelector<HTMLButtonElement>('button');
    assert.ok(trigger);
    act(() => {
      trigger.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    });
    click(trigger);
    const rows = [...document.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"][data-panel-id]')].map((row) => row.dataset.panelId);
    assert.deepEqual([...rows].sort(), [...AIM_MAIN_PANELS].sort());
    assert.ok(document.querySelector('[data-panel-more]'));
  });
});
