/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Rooms of one storey checked in the scene (AIM D-303 step 3). The host sends `ROOMS_VIEW {view}`: the level of the
 * storey, its rooms by GlobalId with the number and whether they need a look, and the floor plan whose walls may be
 * corrected here; null ends it. The cut that lowers the walls and the camera come from the host as ordinary commands.
 */

import { create } from 'zustand';
import { SOURCE } from './bridge-core.js';
import { discardWalls, roomsComputed, useRoomsEdit } from './roomsEdit.js';

export interface NumberedRoom {
  guid: string;
  number: string;
  check: boolean;
}

export interface RoomsView {
  storey: string;
  /** Level of the storey (IFC Z, m). */
  elevation: number;
  /** The floor plan whose walls may be corrected; null = looking only. */
  documentId: string | null;
  /** When the model shown was built; a later one carries the rooms computed from the saved walls. */
  builtAt: string | null;
  rooms: NumberedRoom[];
}

export const useRoomsView = create<{ view: RoomsView | null }>()(() => ({ view: null }));

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The view of the message, null to end it, undefined for a message that is not one. */
export function parseRoomsView(raw: unknown): RoomsView | null | undefined {
  if (!isObj(raw) || raw.source !== SOURCE || raw.type !== 'ROOMS_VIEW') return undefined;
  if (raw.view === null) return null;
  const v = raw.view;
  if (!isObj(v) || typeof v.storey !== 'string' || typeof v.elevation !== 'number' || !Number.isFinite(v.elevation) || !Array.isArray(v.rooms)) return undefined;
  const rooms = v.rooms.flatMap((r: unknown) =>
    isObj(r) && typeof r.guid === 'string' && typeof r.number === 'string' ? [{ guid: r.guid, number: r.number, check: r.check === true }] : []);
  return {
    storey: v.storey,
    elevation: v.elevation,
    documentId: typeof v.document_id === 'string' ? v.document_id : null,
    builtAt: typeof v.built_at === 'string' ? v.built_at : null,
    rooms,
  };
}

export function handleRoomsView(raw: unknown): void {
  const view = parseRoomsView(raw);
  if (view === undefined) return;
  const was = useRoomsView.getState().view;
  // another floor plan (or none): what is drawn over this one goes with it
  // what is drawn over the PDF of a drawing has its own tab and stays
  if (was?.documentId !== view?.documentId) {
    // nothing open, nothing to drop: changes kept in the tab wait for their drawing (wallDraftKeep.ts)
    const { edit, target } = useRoomsEdit.getState();
    if ((edit || target) && target?.view !== 'sheet') discardWalls();
  }
  else if (was?.builtAt !== view?.builtAt) roomsComputed();
  useRoomsView.setState({ view });
}
