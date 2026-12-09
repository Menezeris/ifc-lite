/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-261: the viewer runs inside the AIM host's iframe. There the host owns the start (its information register
 * loads a model on a click), so the viewer's own start screen is not shown and the empty viewer stays clean.
 */
export function isAimEmbedded(): boolean {
  try {
    return typeof window !== 'undefined' && window.parent !== window;
  } catch {
    return true;
  }
}
