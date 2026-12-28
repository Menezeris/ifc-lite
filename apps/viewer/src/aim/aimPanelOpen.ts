/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-379: on a phone the platform shell has a floating camera button over the model, and it covered the copy and
 * edit buttons of an open Properties panel. The viewer tells the host when a panel of the mobile layout opens and when
 * the last one closes, so the shell takes the button away meanwhile. The toolbar's "More actions" menu and every dialog
 * count too, they lie over the same corner. Several panels can overlap for one render while
 * one replaces another, therefore they are counted.
 */
import { useEffect } from 'react';
import { isAimEmbedded } from './aimEmbedded';

let openPanels = 0;

function tellHost(open: boolean) {
  if (!isAimEmbedded()) return;
  const origin = document.referrer ? new URL(document.referrer).origin : '*';
  window.parent.postMessage({ source: 'aim-bridge', type: 'PANEL_OPEN', open }, origin);
}

/** `covers` false: a list that is always there (a fold's other segment), which must not hide the button for good. */
export function useAimPanelOpen(covers: boolean) {
  useEffect(() => {
    if (!covers) return;
    openPanels += 1;
    if (openPanels === 1) tellHost(true);
    return () => {
      openPanels -= 1;
      if (openPanels === 0) tellHost(false);
    };
  }, [covers]);
}

/** For a popup whose content is only mounted while it is open (the toolbar's "More actions" menu, a dialog). */
export function AimPanelOpen() {
  useAimPanelOpen(true);
  return null;
}
