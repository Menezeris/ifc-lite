/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The horizontal cut above a storey: the one path of `SET_SECTION` with a storey and of the 3D | 2D switch (D-477).
 * Moved out of `useAimViewCommands.ts`.
 */

import { useViewerStore } from '@/store';
import { showSectionCut } from '@/store/section-active';
import { sectionAxisRange } from '@/lib/section/section-distance';
import { placementCoordinateInfo } from '@/lib/section/placement-coordinate-info';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { PLAN_CUT } from './planProtocol.js';
import { storeyCutPercent } from './viewCommands.js';
import { sectionRenderBounds as sectionBoundsWith } from './sectionRange.js';
import { followStoreyCut, type StoreyCutPlace } from './storeyCutFollow.js';

type State = ReturnType<typeof useViewerStore.getState>;

/** Obálka, voči ktorej renderer reže (#63). */
export const sectionRenderBounds = (state: Parameters<typeof sectionBoundsWith>[0]) => sectionBoundsWith(state, placementCoordinateInfo);

/** Výška rezu nad podlahou pre pohľad zhora, m: štandardný rez pôdorysu (D-488, Samuel 1 Jan: meter nad podlahou). */
export const TOP_VIEW_CUT_M = PLAN_CUT.standard;

/** Podlažie pre rez: výška podlahy v IFC (m, z `useFloorplanView`) a model, z ktorého je. */
export interface CutStorey { elevation: number; info: { modelId: string } }

/** Zvislý posun rámca modelu podlažia; kým jeho geometria ešte prúdi, rámec prvého načítaného modelu. */
export function storeyFrameY(state: Pick<State, 'models'>, modelId: string): number {
  const frame = state.models.get(modelId)?.geometryResult?.coordinateInfo
    ?? [...state.models.values()].find((m) => m.geometryResult?.coordinateInfo)?.geometryResult?.coordinateInfo;
  return totalYupOffset(frame).y;
}

/** Where the cut at the IFC height `cutZ` (m) lies in the scene's range now; null = range not known yet. */
function cutPlace(cutZ: number, modelId: string): StoreyCutPlace | null {
  const state = useViewerStore.getState();
  // Rozsah, voči ktorému renderer reže (#63: holá federovaná obálka posunula rez).
  const range = sectionAxisRange(sectionRenderBounds(state), 'down');
  const offY = storeyFrameY(state, modelId);
  const position = storeyCutPercent(cutZ, 0, offY, range);
  if (position === null || !range) return null;
  return { key: `${range.min}|${range.max}|${offY}`, position };
}

/**
 * Vodorovný rez `offsetM` metrov nad podlahou podlažia. `after` beží po každom položení rezu, aj po oprave výšky.
 * false = rozsah modelu pre rez ešte nie je známy.
 */
export function cutAtStorey(storey: CutStorey, offsetM: number, flipped: boolean, after: () => void): boolean {
  const place = () => cutPlace(storey.elevation + offsetM, storey.info.modelId);
  const first = place();
  if (!first) return false;
  const apply = (position: number) => {
    showSectionCut(useViewerStore.getState, { axis: 'down', position, flipped });
    after();
  };
  apply(first.position);
  // laptop 24 Dec (L): the range of a model leaving or still streaming in put the cut at 0.09 m instead of 1.10 m
  followStoreyCut(first, place, apply);
  return true;
}

/**
 * The 2D drawing over the 3D cut (ifc-lite's `show3DOverlay`, on by default) is off after a cut from the host unless
 * the host asks for it: over a whole floor its plan lines read as an underlay the user never turned on (12 Dec).
 */
export function applyDrawingOverlay(on: boolean | undefined): void {
  const state = useViewerStore.getState();
  const wanted = on === true;
  if (state.drawing2DDisplayOptions.show3DOverlay !== wanted) state.updateDrawing2DDisplayOptions({ show3DOverlay: wanted });
}
