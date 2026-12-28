/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** A right column whose panels are all in windows of their own is not drawn, so the 3D takes its place (Samuel 28 Dec). */
import '@/test/setup-dom.js';
import { after, afterEach, beforeEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup, render } from '@/test/render.js';
import { fixtureModel, fixtureModels } from '@/test/store-fixture.js';
import { useViewerStore } from '@/store';
import { usePanelControls, type PanelControls } from '@/hooks/usePanelControls';
import { SidebarDock } from '@/components/viewer/sidebar/SidebarDock';
import { describePanels } from './aimPanelsPlan';

const original = useViewerStore.getState();
const WIDTH_PCT = 33;
let controls: PanelControls;

function Shell() {
  controls = usePanelControls();
  return <SidebarDock />;
}

const columns = () => document.querySelectorAll('.shell-dock-right').length;
const state = () => useViewerStore.getState();

beforeEach(() => {
  useViewerStore.setState({ ...fixtureModels({ ...fixtureModel('m'), loadedAt: 1 }), sidebarMode: 'expanded', sidebarWidthPct: WIDTH_PCT });
  act(() => state().showWorkspacePanel('properties'));
});

afterEach(() => {
  cleanup();
  useViewerStore.setState(original, true);
});

after(() => useViewerStore.setState(original, true));

it('closes the column with its last panel and opens it at the same width when the panel is docked back', () => {
  render(<Shell />);
  assert.equal(columns(), 1);
  act(() => controls.floatPanel('properties'));
  assert.equal(columns(), 0);
  assert.equal(describePanels(state()).right_width_pct, null);
  act(() => controls.dockPanel('properties'));
  assert.equal(columns(), 1);
  assert.equal(state().sidebarWidthPct, WIDTH_PCT);
});

it('is closed from the start when the panel floated before a reload', () => {
  act(() => state().floatPanel('properties'));
  render(<Shell />);
  assert.equal(columns(), 0);
});

it('stays closed when the floating Properties are closed', () => {
  render(<Shell />);
  act(() => controls.floatPanel('properties'));
  act(() => controls.closePanel('properties'));
  assert.equal(columns(), 0);
  act(() => controls.openInHome('properties'));
  assert.equal(columns(), 1);
});

it('keeps the column for the lower half of a split', () => {
  act(() => state().setSidebarSecondaryPanel('lens'));
  render(<Shell />);
  act(() => controls.floatPanel('properties'));
  assert.equal(columns(), 1);
  act(() => controls.closePanel('lens'));
  assert.equal(columns(), 0);
});

it('brings the column back with Properties by the button of the rail', () => {
  render(<Shell />);
  act(() => controls.floatPanel('properties'));
  act(() => document.querySelector<HTMLButtonElement>('button[aria-label="Expand sidebar"]')!.click());
  assert.equal(columns(), 1);
  assert.deepEqual(state().floatingPanels.map((p) => p.id), []);
});
