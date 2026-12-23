/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { create } from 'zustand';
import { followCapChanges } from './sectionCap.js';

const style = { pattern: 'diagonal' } as never;

describe('followCapChanges', () => {
  it('turns the drawing over the cut on when the look of the cut surface changes, not otherwise', () => {
    const store = create<any>()((set) => ({
      sectionPlane: { showCap: true, capStyle: style },
      drawing2DDisplayOptions: { show3DOverlay: false },
      updateDrawing2DDisplayOptions: (o: object) => set((s: any) => ({ drawing2DDisplayOptions: { ...s.drawing2DDisplayOptions, ...o } })),
    }));
    const stop = followCapChanges(store as never);
    store.setState({ other: 1 });
    assert.equal(store.getState().drawing2DDisplayOptions.show3DOverlay, false);
    store.setState({ sectionPlane: { showCap: true, capStyle: { pattern: 'brick' } } });
    assert.equal(store.getState().drawing2DDisplayOptions.show3DOverlay, true);
    stop();
  });
});
