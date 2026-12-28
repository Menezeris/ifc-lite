/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-434: the platform frees the model of the window that sent it to another one. The viewer says at the start and at
 * every change whether it holds edits nobody exported or saved, so a viewer with such edits is never unloaded.
 */
import { useEffect } from 'react';
import { isAimEmbedded } from './aimEmbedded';

export function useAimUnsavedEdits(unsaved: boolean): void {
  useEffect(() => {
    if (!isAimEmbedded()) return;
    const origin = document.referrer ? new URL(document.referrer).origin : '*';
    window.parent.postMessage({ source: 'aim-bridge', type: 'UNSAVED_EDITS', unsaved }, origin);
  }, [unsaved]);
}
