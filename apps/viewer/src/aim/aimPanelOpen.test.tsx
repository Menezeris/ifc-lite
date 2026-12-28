/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import '@/test/setup-dom.js';
import { afterEach, beforeEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { act, useState } from 'react';
import type { BimContext } from '@ifc-lite/sdk';
import { BimReactContext } from '@/sdk/BimProvider';
import { advance, cleanup, press, render } from '@/test/render.js';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { MobilePanelHost } from '@/components/viewer/MobilePanelHost';
import { MobileToolbar } from '@/components/viewer/MobileToolbar';

const sent: unknown[] = [];
const parent = Object.getOwnPropertyDescriptor(window, 'parent');
beforeEach(() => {
  sent.length = 0;
  Object.defineProperty(window, 'parent', { configurable: true, value: { postMessage: (m: unknown) => sent.push(m) } });
});
afterEach(() => {
  cleanup();
  if (parent) Object.defineProperty(window, 'parent', parent);
});

const said = (open: boolean) => ({ source: 'aim-bridge', type: 'PANEL_OPEN', open });

it('AIM D-379: tells the host when the first panel opens and when the last one closes', () => {
  let show: (names: string[]) => void = () => {};
  function Panels() {
    const [names, setNames] = useState<string[]>([]);
    show = setNames;
    return names.map((name) => <MobilePanelHost key={name} title={name} onClose={() => {}}>x</MobilePanelHost>);
  }
  render(<Panels />);
  assert.deepEqual(sent, []);
  act(() => show(['Properties']));
  act(() => show(['Properties', 'Hierarchy']));
  act(() => show(['Hierarchy']));
  assert.deepEqual(sent, [said(true)]);
  act(() => show([]));
  assert.deepEqual(sent, [said(true), said(false)]);
});

it('AIM D-379: a list that cannot be closed says nothing', () => {
  render(<MobilePanelHost title="Panels">x</MobilePanelHost>);
  assert.deepEqual(sent, []);
});

it('AIM D-379: the toolbar menu "More actions" counts as a panel while it is open', async () => {
  render(<BimReactContext.Provider value={{} as BimContext}><MobileToolbar /></BimReactContext.Provider>);
  assert.deepEqual(sent, []);
  press(document.querySelector<HTMLElement>('[aria-label="More actions"]')!, 'ArrowDown');
  await advance(10);
  assert.deepEqual(sent, [said(true)]);
  press(document.querySelector<HTMLElement>('[data-mobile-command-menu]')!, 'Escape');
  await advance(10);
  assert.deepEqual(sent, [said(true), said(false)]);
});

it('AIM D-379: a dialog counts as a panel while it is open', () => {
  let show: (open: boolean) => void = () => {};
  function Settings() {
    const [open, setOpen] = useState(false);
    show = setOpen;
    return <Dialog open={open}><DialogContent aria-describedby={undefined}><DialogTitle>Settings</DialogTitle></DialogContent></Dialog>;
  }
  render(<Settings />);
  assert.deepEqual(sent, []);
  act(() => show(true));
  assert.deepEqual(sent, [said(true)]);
  act(() => show(false));
  assert.deepEqual(sent, [said(true), said(false)]);
});
