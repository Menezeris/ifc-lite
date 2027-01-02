/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-515: hiding the page beside the model changes the width of the frame, so the viewer switches between the phone and
 * the desktop layout. The viewport (its renderer and the GPU-instanced elements in it) has to live through the switch.
 */

import '@/test/setup-dom.js';
(globalThis as unknown as { __APP_VERSION__: string }).__APP_VERSION__ = '0.0.0-test';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup } from '@/test/render.js';
import { renderViewerLayout } from '@/test/viewer-layout-harness.js';
import { useViewerStore } from '@/store';
import { formFactorState } from '@/test/form-factor-state';

const ORIGINAL = { width: window.innerWidth, height: window.innerHeight };

function resizeTo(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  act(() => { window.dispatchEvent(new Event('resize')); });
}

beforeEach(() => useViewerStore.setState(formFactorState(false)));
afterEach(() => {
  cleanup();
  resizeTo(ORIGINAL.width, ORIGINAL.height);
  useViewerStore.setState(formFactorState(false));
});

describe('one viewport for every layout (AIM D-515)', () => {
  it('keeps the same viewport element when the layout goes to mobile and back', () => {
    resizeTo(1400, 900);
    const ui = renderViewerLayout();
    const kept = ui.querySelector('[data-kept-viewport]');
    const inside = kept?.firstElementChild;
    assert.ok(kept && inside, 'the viewport stands in the desktop layout');
    assert.ok(ui.querySelector('#viewport-panel')?.contains(kept));

    resizeTo(500, 900);
    assert.equal(useViewerStore.getState().isMobile, true);
    assert.equal(ui.querySelector('[data-mobile-viewport] [data-kept-viewport]'), kept);
    assert.equal(kept.firstElementChild, inside, 'not mounted again');

    resizeTo(1400, 900);
    assert.equal(useViewerStore.getState().isMobile, false);
    assert.equal(ui.querySelector('#viewport-panel [data-kept-viewport]'), kept);
    assert.equal(kept.firstElementChild, inside, 'not mounted again');
    assert.equal(ui.querySelectorAll('[data-kept-viewport]').length, 1);
  });
});
