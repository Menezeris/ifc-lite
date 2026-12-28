/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The tab of the photo looked at (AIM D-455): opened, renamed and closed as the quick look says. */

import { useCapturePinsStore } from './capturePinsStore.js';
import { commit, current } from './viewTabsApply.js';
import { closeTab, openPhotoTab, PHOTO_TAB_ID } from './viewTabsPlan.js';
import { useAimViewTabs } from './viewTabsStore.js';
import { singleTiles } from './viewTilesPlan.js';

const holdsPhoto = (s: { tabs: readonly { id: string }[] }) => s.tabs.some((t) => t.id === PHOTO_TAB_ID);

// Whoever closes the tab, its cross, "close all" or the host, closes the photo.
useAimViewTabs.subscribe((now, before) => {
  if (holdsPhoto(before) && !holdsPhoto(now)) useCapturePinsStore.getState().closeLook();
});

/** The photo looked at -> its tab (AIM D-455); the bar calls it for every other photo, null = closed. */
export function syncPhoto(label: string | null): void {
  const s = current();
  if (label !== null) return commit(openPhotoTab(s, label));
  if (holdsPhoto(s)) commit(closeTab(s, PHOTO_TAB_ID));
}

/** The photo went to the page beside the model: tiles that held only the photo and the 3D view would stay half empty. */
export function photoLeft(): void {
  const { layout, tiles, sizes } = useAimViewTabs.getState();
  const others = tiles.filter((id) => id !== null && id !== PHOTO_TAB_ID);
  commit(closeTab(current(), PHOTO_TAB_ID), others.length < 2 ? singleTiles() : { layout, tiles, sizes });
}
