/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * An element with its surroundings (AIM D-532): the box around it cuts the model, what stands around stays in sight and
 * the camera goes to the box. The scene before is kept with its cuts, so the host's second click puts it all back.
 */

import { useViewerStore } from '@/store';
import type { SectionBox } from '@/store/types';
import { leavePlan } from './plan2d.js';
import { usePlan2d } from './plan2dStore.js';
import { ROOM_CLASSES, keepCuts, keepScene } from './sceneKeep.js';
import { spaceTop } from './sectionBoxScene.js';

/** A cut this far under the top of a room takes its ceiling away and leaves the walls. */
const OPEN_TOP_M = 0.05;
const PADDING = 1.1;
/** The camera animates this long, as with the other framing commands. */
const MOVE_MS = 300;
const Y = 1;

/** The box of one room without its ceiling, so the room is seen from above; any other box as it is. */
export function openedBox(box: SectionBox, top: number | null): SectionBox {
  const cut = top === null ? null : top - OPEN_TOP_M;
  if (cut === null || cut <= box.min[Y] || cut >= box.max[Y]) return box;
  return { min: box.min, max: [box.max[0], cut, box.max[2]] };
}

export async function showInContext(ids: readonly number[], around: SectionBox): Promise<void> {
  if (usePlan2d.getState().storey) {
    leavePlan();
    // The pose to come back to is the one 3D returns to, not the plan.
    await new Promise((done) => setTimeout(done, MOVE_MS));
  }
  keepScene(false);
  keepCuts();
  const state = useViewerStore.getState();
  const hidden = new Set(state.hiddenEntities);
  for (const id of ids) hidden.delete(id);
  state.restoreVisibilityState({ isolated: null, ghostExcept: null, hidden });
  // The volume of a room would cover what stands in it.
  useViewerStore.setState((s) => ({ typeVisibility: { ...s.typeVisibility, ...Object.fromEntries(ROOM_CLASSES.map((key) => [key, false])) } }));
  state.clearSectionPlanes();
  state.dismissSectionUndo();
  const box = openedBox(around, spaceTop(ids));
  state.setSectionBox(box);
  state.setSectionVisible(true);
  const [x0, y0, z0] = box.min;
  const [x1, y1, z1] = box.max;
  await state.cameraCallbacks.frameBounds?.({ x: x0, y: y0, z: z0 }, { x: x1, y: y1, z: z1 }, { padding: PADDING, durationMs: MOVE_MS });
}
