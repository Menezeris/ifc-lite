/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The model's own tab (AIM D-488): the height of the cut as a person types or steps it, and the room the tab takes. */
import '@/test/setup-dom.js';
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup, render } from '@/test/render.js';
import { CutHeight, modelTabWidth } from './AimModelTab.js';

describe('the height of the cut', () => {
  afterEach(cleanup);
  const field = (value: number) => {
    const got: number[] = [];
    const ui = render(<CutHeight value={value} onChange={(v) => got.push(v)} />);
    const input = ui.querySelector('input')!;
    const type = (text: string) => {
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    };
    return { got, input, type, buttons: [...ui.querySelectorAll('button')] };
  };
  it('steps by 10 cm and stops at the limits', () => {
    const { got, buttons } = field(1);
    act(() => buttons[0].click());
    act(() => buttons[1].click());
    assert.deepEqual(got, [0.9, 1.1]);
    cleanup();
    assert.equal(field(0.1).buttons[0].disabled, true);
  });
  it('takes a typed height with a comma, a dot or the unit, keeps the old one for nonsense', () => {
    const { got, type, input } = field(1);
    for (const text of ['1,25 m', '1.4', '99', 'abc', '']) type(text);
    assert.deepEqual(got, [1.25, 1.4, 5]);
    assert.match(input.value, /^1[.,]0 m$/);
  });
});

it('the tab is narrow while a document covers the model and grows with the name of the storey', () => {
  assert.ok(modelTabWidth(true, '1NP') < modelTabWidth(false, null));
  assert.ok(modelTabWidth(false, null) < modelTabWidth(false, '1NP'));
  assert.ok(modelTabWidth(false, '1NP') < modelTabWidth(false, 'Prvé nadzemné podlažie'));
});
