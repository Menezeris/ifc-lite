/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Rooms of the loaded models: their meshes by globalId (`AimRoomFillLayer` fills their floors, AIM #319) and the ones
 * the host has numbered (AIM D-303 step 3) found by GlobalId, with the colour of their floor.
 */

import type { MeshData } from '@ifc-lite/geometry';
import type { useViewerStore } from '../store/index.js';
import { toGlobalIdFromModels } from '../store/globalId.js';
import { resolveGuids } from './bridge-protocol.js';
import type { NumberedRoom, RoomsView } from './roomsView.js';

type State = ReturnType<typeof useViewerStore.getState>;

/** Floor of a room that fits and of one to check (mockup krok3). */
export const ROOM_OK_COLOR = '#60a5fa';
export const ROOM_CHECK_COLOR = '#f97316';

/** The numbered rooms the loaded models know, by globalId; a room of a version still to come is left out. */
export function numberedRooms(models: State['models'], view: RoomsView | null): Map<number, NumberedRoom> {
  const out = new Map<number, NumberedRoom>();
  for (const room of view?.rooms ?? []) {
    const [ref] = resolveGuids(models, [room.guid]);
    if (ref) out.set(toGlobalIdFromModels(models, ref.modelId, ref.expressId), room);
  }
  return out;
}

/** Meshe triedy (IfcSpace, IfcCovering) podľa globalId zo všetkých modelov federácie. */
export function meshesOf(state: State, ifcType = 'IfcSpace'): Map<number, MeshData[]> {
  const out = new Map<number, MeshData[]>();
  const add = (meshes: readonly MeshData[] | undefined) => {
    for (const m of meshes ?? []) {
      if (m.ifcType !== ifcType) continue;
      const list = out.get(m.expressId);
      if (list) list.push(m);
      else out.set(m.expressId, [m]);
    }
  };
  for (const model of state.models.values()) add(model.geometryResult?.meshes);
  if (state.models.size === 0) add(state.geometryResult?.meshes);
  return out;
}
