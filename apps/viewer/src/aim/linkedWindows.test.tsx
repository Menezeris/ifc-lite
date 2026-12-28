/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Linked windows of the platform (AIM D-434): the note about unsaved edits and the link to the register. */
import '@/test/setup-dom.js';
import { afterEach, beforeEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup, render } from '@/test/render.js';
import { AimInspectorTabs } from './AimInspectorTabs';
import { setHostActionPost, setHostActions } from './aimHostActions';
import { useAimPanelStore } from './aimPanelStore';
import { useAimUnsavedEdits } from './aimUnsavedEdits';

const sent: unknown[] = [];
const parent = Object.getOwnPropertyDescriptor(window, 'parent');

beforeEach(() => {
  sent.length = 0;
  Object.defineProperty(window, 'parent', { configurable: true, value: { postMessage: (m: unknown) => sent.push(m) } });
});

afterEach(() => {
  cleanup();
  setHostActionPost(null);
  if (parent) Object.defineProperty(window, 'parent', parent);
});

it('AIM D-434: tells the host at the start and at every change whether there are unsaved edits', () => {
  function Edits({ unsaved }: { unsaved: boolean }) {
    useAimUnsavedEdits(unsaved);
    return null;
  }
  const said = (unsaved: boolean) => ({ source: 'aim-bridge', type: 'UNSAVED_EDITS', unsaved });
  render(<Edits unsaved={false} />);
  render(<Edits unsaved />);
  assert.deepEqual(sent, [said(false), said(true)]);
});

it('AIM D-434: a selected element links to its row in the register, only when the host opens it', () => {
  setHostActionPost((m) => sent.push(m));
  act(() => useAimPanelStore.setState({ embedded: true, panel: { status: 'ready', data: {} as never } }));
  render(<AimInspectorTabs />);
  assert.equal(document.querySelector('[data-aim-element-register]'), null);
  act(() => setHostActions([], false, ['register_database']));
  act(() => document.querySelector<HTMLButtonElement>('[data-aim-element-register]')!.click());
  assert.deepEqual(sent, [{ source: 'aim-bridge', type: 'HOST_ACTION', action: 'register_database' }]);
});
