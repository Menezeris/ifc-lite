/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What the document bar offers for the drawing of the open tab (Samuel 16 Dec): a placed drawing gets the
 * "Podklad v 3D" switch (the same session state as the eye in the underlay list), a host PDF that is not placed yet
 * gets "Umiestniť do modelu" (starts the calibration), anything else nothing. Pure, so it is tested without React.
 */

export type DocBarUnderlayMode = 'toggle' | 'place' | null;

export interface DocBarUnderlayInput {
  docId: string;
  /** Kind of the viewer document; underlays are PDF only (D-283 point 11). */
  kind: string | undefined;
  /** The drawing has a placement (calibrated) in the viewer's underlay list. */
  placed: boolean;
}

export function docBarUnderlayMode({ docId, kind, placed }: DocBarUnderlayInput): DocBarUnderlayMode {
  if (!kind || kind === 'image') return null;
  if (placed) return 'toggle';
  // A local file has no AIM document to store the calibration on (UNDERLAY_SAVE needs a host document id).
  return docId.startsWith('local:') ? null : 'place';
}

/** The storey to calibrate a new drawing on: the document's own storey, else the first one loaded. */
export function placeTargetStorey<T extends { guid: string }>(storeyGuid: string | null | undefined, options: readonly T[]): T | null {
  return options.find((o) => o.guid === storeyGuid) ?? options[0] ?? null;
}
