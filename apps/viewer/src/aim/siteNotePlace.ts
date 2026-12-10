/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Site notes (AIM D-272): pin a photo or 360 note to the place it shows. The ribbon button "Site note" (shown only
 * when the host announces `site_note` in HOST_ACTIONS) starts a place mode; the next pick ends it:
 * - a click on an element in 3D: the element's GlobalId, a point in its bounds (room: 1.5 m above its floor) and the
 *   camera heading;
 * - a click on a calibrated floor plan page: the plan pin (u, v) and the same point in 3D at 1.5 m above the storey.
 * The viewer posts `SITE_NOTE_PLACE` and the host opens its note dialog (camera, text). Pins of saved notes come back
 * in `CAPTURES_LOAD` and show in 3D (CapturePinLayer) and on the plan pages (AimPlanSiteNotePins).
 * This file holds the mode and the channel (set by siteNoteBridge.ts); the geometry is in `siteNoteGeometry.ts`.
 */

import { create } from 'zustand';

import { SOURCE } from './bridge-core.js';
import type { SiteNotePlan } from './siteNoteGeometry.js';

type Vec3 = { x: number; y: number; z: number };

/** The HOST_ACTIONS entry of a host that handles site notes. */
export const SITE_NOTE_ACTION = 'site_note';

export interface SiteNotePlaceMessage {
  source: typeof SOURCE;
  type: 'SITE_NOTE_PLACE';
  /** GlobalId of the picked element (a 3D pick), or null (a plan pick). */
  guid: string | null;
  /** GlobalId of the storey of the plan page (a plan pick), or null. */
  storeyGuid: string | null;
  world: Vec3 | null;
  /** View direction around the vertical axis, radians (0 = towards IFC +Y). */
  yaw: number | null;
  plan: SiteNotePlan | null;
}

/** Eye height of a pin above the floor of a room (m). */
export const PIN_EYE_HEIGHT = 1.5;

/** A pin point inside the picked element's world bounds: its centre, at eye height for a tall box (a room). */
export function pinPointInBounds(bounds: { min: Vec3; max: Vec3 }): Vec3 {
  const height = bounds.max.y - bounds.min.y;
  return {
    x: (bounds.min.x + bounds.max.x) / 2,
    y: bounds.min.y + Math.min(PIN_EYE_HEIGHT, height / 2),
    z: (bounds.min.z + bounds.max.z) / 2,
  };
}

/** Heading of the camera around the vertical axis in IFC plan terms (radians, 0 = +Y, counter-clockwise), or null. */
export function cameraYaw(cam: { position: Vec3; target: Vec3 } | null | undefined): number | null {
  if (!cam) return null;
  const fx = cam.target.x - cam.position.x;
  // Viewer z is -IFC y.
  const fy = -(cam.target.z - cam.position.z);
  if (Math.hypot(fx, fy) < 1e-6) return null;
  return Math.atan2(-fx, fy);
}

interface SiteNotePlaceState {
  /** The host handles site notes (announced `site_note`). */
  available: boolean;
  /** Place mode: the next 3D or plan pick is the note's place. */
  placing: boolean;
  setAvailable: (available: boolean) => void;
  start: () => void;
  cancel: () => void;
}

export const useSiteNotePlace = create<SiteNotePlaceState>((set) => ({
  available: false,
  placing: false,
  setAvailable: (available) => set(available ? { available } : { available, placing: false }),
  start: () => set((s) => (s.available ? { placing: true } : s)),
  cancel: () => set({ placing: false }),
}));

type Post = (msg: SiteNotePlaceMessage) => void;
let post: Post | null = null;

/** Set by AimBridge on connect, cleared on disconnect. */
export function setSiteNotePost(next: Post | null): void {
  post = next;
  if (!next) useSiteNotePlace.getState().setAvailable(false);
}

/** Ends the place mode with the picked place and sends it to the host. */
export function placeSiteNote(place: Omit<SiteNotePlaceMessage, 'source' | 'type'>): boolean {
  if (!useSiteNotePlace.getState().placing || !post) return false;
  useSiteNotePlace.getState().cancel();
  post({ source: SOURCE, type: 'SITE_NOTE_PLACE', ...place });
  return true;
}
