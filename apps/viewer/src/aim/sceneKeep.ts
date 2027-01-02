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
import type { CameraViewpoint, SectionPlane } from '../store/types.js';

/** Volumes that stand over what is in them. */
export const ROOM_CLASSES = ['spaces', 'spatialZones'] as const;

interface KeptScene {
  viewpoint: CameraViewpoint | null;
  isolated: Set<number> | null;
  ghostExcept: Set<number> | null;
  hidden: Set<number>;
  rooms: Record<(typeof ROOM_CLASSES)[number], boolean>;
  /** The group hides the rest or makes it translucent, so a scene without either means the person ended it. */
  rest: boolean;
  /** The cuts before the box around an element (`keepCuts`); null = the group did not touch them. */
  cuts: { active: SectionPlane; others: readonly SectionPlane[] } | null;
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
    cuts: null,
  };
}

/** The box around an element replaces the cuts of the person, so the kept scene holds them too. */
export function keepCuts(): void {
  if (!kept || kept.cuts) return;
  const { sectionPlane, inactiveSectionPlanes } = useViewerStore.getState();
  kept.cuts = { active: sectionPlane, others: inactiveSectionPlanes };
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
  // The box switches the rooms off itself, so after it both states come back.
  for (const key of ROOM_CLASSES) if (!before.rooms[key] || before.cuts) typeVisibility[key] = before.rooms[key];
  useViewerStore.setState({ typeVisibility });
  if (before.cuts) {
    useViewerStore.setState({ sectionPlane: before.cuts.active, inactiveSectionPlanes: [...before.cuts.others], sectionUndo: null });
  }
  if (before.viewpoint) state.cameraCallbacks.applyViewpoint?.(before.viewpoint, true);
  return true;
}
