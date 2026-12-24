/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * A storey cut from the host stays at its height while the models under it change (laptop 24 Dec, candidate L: ASR
 * open, then OCB_2 alone read "Zhora · 0.09 m" instead of 1.10 m). The cut is stored as a percent of the scene's
 * height range; the range at the moment of the cut was still that of the model being unloaded, or of a model still
 * streaming in. So while the cut is the one the host asked for, a new range or a new model frame places it again.
 * The person moving or closing the cut ends this.
 */

/** The cut where it belongs now: `key` names the range and frame it was measured in, null = range not known yet. */
export interface StoreyCutPlace {
  key: string;
  position: number;
}

/** The parts of the section state this needs. */
export interface CutPlaneState {
  sectionPlane: { axis: string; position: number; enabled: boolean };
}

interface Follow {
  key: string;
  position: number;
  place: () => StoreyCutPlace | null;
  apply: (position: number) => void;
}

let follow: Follow | null = null;

/** Starts following a storey cut just put on screen at `first`. */
export function followStoreyCut(
  first: StoreyCutPlace,
  place: () => StoreyCutPlace | null,
  apply: (position: number) => void,
): void {
  follow = { key: first.key, position: first.position, place, apply };
}

/** Stops following (a new cut of another kind, or the viewer goes away). */
export function stopStoreyCutFollow(): void {
  follow = null;
}

/** Call on every store change: places the cut again when its range changed and the person did not touch it. */
export function onStoreChangeForCut(state: CutPlaneState): void {
  if (!follow) return;
  const plane = state.sectionPlane;
  if (!plane.enabled || plane.axis !== 'down' || Math.abs(plane.position - follow.position) > 1e-6) {
    follow = null; // the person moved or closed it, or another cut replaced it
    return;
  }
  const now = follow.place();
  if (!now || now.key === follow.key) return;
  follow.key = now.key;
  follow.position = now.position;
  if (Math.abs(now.position - plane.position) > 1e-6) follow.apply(now.position);
}
