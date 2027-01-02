/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The scene as it was before the host showed a group alone (AIM D-520): the cube of a group in the host's table is a
 * switch, so its second click puts back the camera, what was hidden, isolated or translucent, and the rooms the group
 * brought. What is selected stays, the person may have picked something meanwhile. Once the person ended the group in
 * the viewer itself (show all, the cross of the isolation), nothing is put back over what they see.
 */

import { useViewerStore } from '../store/index.js';
import type { CameraViewpoint } from '../store/types.js';

const ROOM_CLASSES = ['spaces', 'spatialZones'] as const;

interface KeptScene {
  viewpoint: CameraViewpoint | null;
  isolated: Set<number> | null;
  ghostExcept: Set<number> | null;
  hidden: Set<number>;
  rooms: Record<(typeof ROOM_CLASSES)[number], boolean>;
  /** The group hides the rest or makes it translucent, so a scene without either means the person ended it. */
  rest: boolean;
}

let kept: KeptScene | null = null;

/** Keeps the scene before the first group; the next group replaces the one shown, not what was before it. */
export function keepScene(rest: boolean): void {
  if (kept) {
    kept.rest = rest;
    return;
  }
  const state = useViewerStore.getState();
  kept = {
    viewpoint: state.cameraCallbacks.getViewpoint?.() ?? null,
    isolated: state.isolatedEntities && new Set(state.isolatedEntities),
    ghostExcept: state.ghostExceptEntities && new Set(state.ghostExceptEntities),
    hidden: new Set(state.hiddenEntities),
    rooms: { spaces: state.typeVisibility.spaces, spatialZones: state.typeVisibility.spatialZones },
    rest,
  };
}

/** Another command took the scene over, or the bridge ended: what was before no longer matters. */
export function forgetScene(): void {
  kept = null;
}

/** Puts the kept scene back; false when there is none, or when the person ended the group themselves. */
export function returnScene(): boolean {
  const before = kept;
  kept = null;
  if (!before) return false;
  const state = useViewerStore.getState();
  if (before.rest && state.isolatedEntities === null && state.ghostExceptEntities === null) return false;
  state.restoreVisibilityState(before);
  const typeVisibility = { ...state.typeVisibility };
  for (const key of ROOM_CLASSES) if (!before.rooms[key]) typeVisibility[key] = false;
  useViewerStore.setState({ typeVisibility });
  if (before.viewpoint) state.cameraCallbacks.applyViewpoint?.(before.viewpoint, true);
  return true;
}
