/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** UI audit 24 Dec: beside a page only the review of proposals stands above the drawing, the rest is under "Nástroje". */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup, click, render } from '@/test/render';
import { AimDigitizeControls } from './AimDigitizeBar';
import { useAimDigitize } from './aimDigitize.js';
import { useAimPanelStore } from './aimPanelStore';

const META = { confirmed: true, storeyId: 's1', sheetType: 'floor_plan', scale: 50, storeys: [{ id: 's1', name: '1NP' }] };
const has = (root: ParentNode, name: string) => root.querySelector(`[data-aim-digitize-${name}]`) !== null;
const button = (root: ParentNode) => {
  const found = root.querySelector<HTMLButtonElement>('[data-aim-digitize-tools]');
  assert.ok(found);
  return found;
};

describe('tools above a drawing beside a page', () => {
  beforeEach(() => {
    useAimPanelStore.setState({ embedded: true });
    useAimDigitize.setState({
      sheets: { d1: { kind: 'sheet', calibrated: [1] } as never }, activeDoc: 'd1', page: 1, calibrated: [1], tool: 'select', toolsOpen: null, meta: META as never,
    });
  });
  afterEach(cleanup);

  it('keeps the review in sight and opens the tools on request', () => {
    const root = render(<AimDigitizeControls docId="d1" />);
    for (const name of ['confirm', 'reject', 'next']) assert.ok(has(root, name), name);
    assert.equal(has(root, 'tool'), false);
    click(button(root));
    for (const tool of ['select', 'room', 'element', 'calibrate']) assert.ok(root.querySelector(`[data-aim-digitize-tool="${tool}"]`), tool);
    click(button(root));
    assert.equal(has(root, 'tool'), false);
  });

  it('opens by itself for a drawing without a scale or storey, and for a tool started by its key', () => {
    useAimDigitize.setState({ calibrated: [] });
    const root = render(<AimDigitizeControls docId="d1" />);
    assert.ok(has(root, 'tool'), 'not calibrated');
    act(() => useAimDigitize.setState({ calibrated: [1] }));
    assert.equal(has(root, 'tool'), false);
    act(() => useAimDigitize.setState({ tool: 'room' }));
    assert.ok(has(root, 'tool'), 'drawing a room');
    click(button(root));
    assert.equal(useAimDigitize.getState().tool, 'select', 'closing the tools ends the tool');
    assert.equal(has(root, 'tool'), false);
  });
});
