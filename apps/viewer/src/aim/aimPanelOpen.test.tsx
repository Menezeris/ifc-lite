/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import '@/test/setup-dom.js';
import { afterEach, beforeEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { act, useState } from 'react';
import { cleanup, render } from '@/test/render.js';
import { MobilePanelHost } from '@/components/viewer/MobilePanelHost';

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
