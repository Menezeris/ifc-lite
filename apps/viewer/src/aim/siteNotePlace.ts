/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The exact place of a record (AIM D-272, by the host since D-404). The Quick record of the platform asks for it with
 * `SITE_NOTE_PICK {active}`; the next click ends the place mode:
 * - in 3D: the point of the surface under the pointer and the GlobalId of its element (siteNoteBridge.ts);
 * - on a calibrated floor plan page: the plan pin (u, v) and the same point in 3D at 1.5 m above the storey.
 * The viewer answers `SITE_NOTE_PLACE`, or `SITE_NOTE_PLACE_CANCEL` after Escape. Pins of saved records come back in
 * `CAPTURES_LOAD` and show in 3D (CapturePinLayer) and on the plan pages (AimPlanSiteNotePins).
 * This file holds the mode and the channel (set by siteNoteBridge.ts); the geometry is in `siteNoteGeometry.ts`.
 */

import { create } from 'zustand';

import { SOURCE } from './bridge-core.js';
import type { SiteNotePlan } from './siteNoteGeometry.js';

type Vec3 = { x: number; y: number; z: number };

export interface SiteNotePlaceMessage {
  source: typeof SOURCE;
  type: 'SITE_NOTE_PLACE';
  /** GlobalId of the element under the click (a 3D pick), or null (a plan pick). */
  guid: string | null;
  /** GlobalId of the storey of the plan page (a plan pick), or null. */
  storeyGuid: string | null;
  world: Vec3 | null;
  /** View direction around the vertical axis, radians (0 = towards IFC +Y). */
  yaw: number | null;
  plan: SiteNotePlan | null;
}

export interface SiteNoteCancelMessage {
  source: typeof SOURCE;
  type: 'SITE_NOTE_PLACE_CANCEL';
}

/** Eye height of a pin above the floor of a room or a storey (m). */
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
  /** Place mode: the next 3D or plan click is the place. */
  placing: boolean;
}

export const useSiteNotePlace = create<SiteNotePlaceState>(() => ({ placing: false }));

type Post = (msg: SiteNotePlaceMessage | SiteNoteCancelMessage) => void;
let post: Post | null = null;

/** Set on connect; without a host there is nobody to give the place to. */
export function setSiteNotePost(next: Post | null): void {
  post = next;
  if (!next) useSiteNotePlace.setState({ placing: false });
}

/** Host -> viewer `SITE_NOTE_PICK`: begins the place mode, or ends it without an answer. True when it was one. */
export function handleSiteNotePick(data: unknown): boolean {
  const msg = data as { source?: unknown; type?: unknown; active?: unknown } | null;
  if (msg?.source !== SOURCE || msg.type !== 'SITE_NOTE_PICK') return false;
  useSiteNotePlace.setState({ placing: msg.active === true && post !== null });
  return true;
}

/** Ends the place mode with the clicked place and sends it to the host. */
export function placeSiteNote(place: Omit<SiteNotePlaceMessage, 'source' | 'type'>): boolean {
  if (!useSiteNotePlace.getState().placing || !post) return false;
  useSiteNotePlace.setState({ placing: false });
  post({ source: SOURCE, type: 'SITE_NOTE_PLACE', ...place });
  return true;
}

/** The person gave up: the host's window comes back without a point. */
export function cancelSiteNote(): void {
  if (!useSiteNotePlace.getState().placing) return;
  useSiteNotePlace.setState({ placing: false });
  post?.({ source: SOURCE, type: 'SITE_NOTE_PLACE_CANCEL' });
}
