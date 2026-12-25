/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Site notes (AIM D-272), the store glue: the channel to the host and the 3D pick. While the place mode is on, the
 * next selected element is the note's place: its GlobalId, a pin point in its bounds and the camera heading go to the
 * host as SITE_NOTE_PLACE. Wired once per bridge connection from `wireDocumentEvents` (docBridge.ts), so AimBridge
 * stays at its size budget.
 *
 * The viewport reads the selection for `selectionBounds` from its last render, so inside the store's own update it still
 * answers for the element selected before: the note got a point of another element, or none (D-362). The place is
 * therefore sent after that render.
 */

import { useViewerStore } from '@/store';
import { guidForEntity } from './bridge-core.js';
import {
  cameraYaw,
  pinPointInBounds,
  placeSiteNote,
  setSiteNotePost,
  useSiteNotePlace,
  type SiteNotePlaceMessage,
} from './siteNotePlace.js';

let stopWatching: (() => void) | null = null;
let rendered: ReturnType<typeof setTimeout> | undefined;

export function wireSiteNotes(post: (msg: SiteNotePlaceMessage) => void): void {
  setSiteNotePost(post);
  stopWatching?.();
  stopWatching = useViewerStore.subscribe((state, previous) => {
    if (state.selectedEntity === previous.selectedEntity || !state.selectedEntity) return;
    if (!useSiteNotePlace.getState().placing) return;
    const guid = guidForEntity(state.models, state.selectedEntity);
    if (!guid) return;
    const callbacks = state.cameraCallbacks;
    const yaw = cameraYaw(callbacks.getViewpoint?.() ?? null);
    clearTimeout(rendered);
    rendered = setTimeout(() => {
      const bounds = callbacks.selectionBounds?.() ?? null;
      placeSiteNote({ guid, storeyGuid: null, world: bounds ? pinPointInBounds(bounds) : null, yaw, plan: null });
    }, 0);
  });
}
