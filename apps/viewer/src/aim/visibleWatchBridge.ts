/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Store side of `visibleWatch.ts` (AIM D-424), loaded with the first VISIBLE_WATCH of the host. */

import { useViewerStore } from '../store/index.js';
import { getVisibleBasketEntityRefsFromStore, visibilityFingerprint } from '../store/basketVisibleSet.js';
import { SOURCE } from './bridge-core.js';
import { createVisibleWatch, readVisibleWatch, visibleGuids, type VisibleWatch } from './visibleWatch.js';

/** A drag of a slider or a class toggle changes the store many times; the host gets one answer. */
const SETTLE_MS = 100;

let watch: VisibleWatch | null = null;

export function runVisibleWatch(raw: unknown, post: (msg: object) => void): void {
  const message = readVisibleWatch(raw);
  if (!message) {
    console.warn('[aim-bridge] VISIBLE_WATCH: invalid message', raw);
    return;
  }
  watch ??= createVisibleWatch({
    getState: useViewerStore.getState,
    subscribe: (fn) => useViewerStore.subscribe(fn),
    busy: (state) => state.geometryStreamingActive,
    fingerprint: visibilityFingerprint,
    read: (state, ownIsolation) => ({
      guids: visibleGuids(state.models, getVisibleBasketEntityRefsFromStore(ownIsolation, state)),
      models: state.models.size,
    }),
    post: (answer) => post({ source: SOURCE, type: 'VISIBLE_ELEMENTS', ...answer }),
    later: (fn) => {
      const timer = setTimeout(fn, SETTLE_MS);
      return () => clearTimeout(timer);
    },
  });
  watch.set(message);
}

export function stopVisibleWatch(): void {
  watch?.stop();
  watch = null;
}
