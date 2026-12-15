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
 * This file: the pure geometry (tested); `siteNotePlace.ts` holds the mode and the channel.
 */

import {
  ifcMetresToPage,
  ifcToWorld,
  pageToIfcMetres,
  worldToIfcMetres,
  worldToIfcZ,
  type Affine2x3,
} from '@ifc-lite/drawing-underlay';

import { PIN_EYE_HEIGHT } from './siteNotePlace.js';

type Vec3 = { x: number; y: number; z: number };

export interface SiteNotePlan {
  documentId: string;
  page: number;
  /** 0 = left edge, 1 = right. */
  u: number;
  /** 0 = top edge, 1 = bottom. */
  v: number;
}

export interface PagePlacementLike {
  affine: Affine2x3;
  pageSize: [number, number];
  page: number;
  storeyGuid: string;
  storeyZ: number;
  plane?: unknown;
}

/** A capture pin's own plan anchor (CAPTURES_LOAD passes it through unchecked): a document, a page and u, v in 0..1. */
export function isSiteNotePlan(value: unknown): value is SiteNotePlan {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  const unit = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1;
  return typeof p.documentId === 'string' && Number.isInteger(p.page) && unit(p.u) && unit(p.v);
}

/** A pin belongs to a plan when its height is within this band above the plan's storey (m). */
const STOREY_BAND_BELOW = 0.5;
const STOREY_BAND_ABOVE = 4.5;
const EDGE_PCT = 2;

/** A click on a plan page at (u, v) as a note place: the plan pin and the point in 3D at eye height. */
export function planPick(
  placement: PagePlacementLike,
  offset: Vec3,
  documentId: string,
  u: number,
  v: number,
): { plan: SiteNotePlan; world: Vec3 | null } {
  const plan = { documentId, page: placement.page, u: clamp01(u), v: clamp01(v) };
  const [w, h] = placement.pageSize;
  if (!(w > 0) || !(h > 0) || placement.plane) return { plan, world: null };
  const ifc = pageToIfcMetres(placement.affine, { x: plan.u * w, y: (1 - plan.v) * h });
  const world = ifcToWorld(ifc, placement.storeyZ + PIN_EYE_HEIGHT, offset);
  if (![world.x, world.y, world.z].every(Number.isFinite)) return { plan, world: null };
  return { plan, world };
}

/**
 * Where a pin sits on a plan page, in % of the page (top-left origin), or null when it is not on this page. A pin with
 * its own plan anchor on this page uses it; else a 3D pin is projected when its height is within the plan's storey.
 */
export function pinOnPage(
  placement: PagePlacementLike,
  offset: Vec3,
  documentId: string,
  pin: { world: Vec3; plan?: unknown },
): { left: number; top: number } | null {
  if (isSiteNotePlan(pin.plan)) {
    if (pin.plan.documentId !== documentId || pin.plan.page !== placement.page) return null;
    return { left: pin.plan.u * 100, top: pin.plan.v * 100 };
  }
  const [w, h] = placement.pageSize;
  if (!(w > 0) || !(h > 0) || placement.plane) return null;
  const z = worldToIfcZ(pin.world, offset) - placement.storeyZ;
  if (z < -STOREY_BAND_BELOW || z > STOREY_BAND_ABOVE) return null;
  try {
    const page = ifcMetresToPage(placement.affine, worldToIfcMetres(pin.world, offset));
    const left = (page.x / w) * 100;
    const top = ((h - page.y) / h) * 100;
    if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
    if (left < -EDGE_PCT || left > 100 + EDGE_PCT || top < -EDGE_PCT || top > 100 + EDGE_PCT) return null;
    return { left, top };
  } catch {
    return null;
  }
}

/**
 * The screen angle (degrees, clockwise from the page's right, CSS rotate) of a pin's heading on a plan page, or null
 * when the page has no flat calibration. `yaw`: radians, 0 = IFC +Y, counter-clockwise (D-073).
 */
export function pageHeading(placement: PagePlacementLike, at: { left: number; top: number }, yaw: number): number | null {
  const [w, h] = placement.pageSize;
  if (!(w > 0) || !(h > 0) || placement.plane || !Number.isFinite(yaw)) return null;
  const from = { x: (at.left / 100) * w, y: (1 - at.top / 100) * h };
  const ifc = pageToIfcMetres(placement.affine, from);
  const tip = ifcMetresToPage(placement.affine, { x: ifc.x - Math.sin(yaw), y: ifc.y + Math.cos(yaw) });
  const angle = (Math.atan2(-(tip.y - from.y), tip.x - from.x) * 180) / Math.PI;
  return Number.isFinite(angle) ? angle : null;
}

/** Half of a phone camera's horizontal field of view (about 65 degrees wide) and the cone's length (m). */
export const CONE_HALF_ANGLE = 0.57;
export const CONE_LENGTH = 2.5;
export const RING_RADIUS = 1.2;
const RING_STEPS = 16;

/** The direction of `yaw` in the viewer frame (Y up; viewer z is -IFC y). */
export function viewerDirection(yaw: number): { x: number; z: number } {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

/**
 * The outline of a pin's view in the viewer world: a cone for a photo with a heading, a ring for a panorama. `pitch`
 * (radians, up positive, Samuel 15 Dec) tilts the cone: its far edge rises and gets shorter on the floor plane.
 */
export function viewOutline(pin: { kind: 'photo' | 'pano360'; world: Vec3; yaw?: number; pitch?: number }): Vec3[] {
  const at = pin.world;
  if (pin.kind === 'pano360') {
    return Array.from({ length: RING_STEPS }, (_, i) => {
      const a = (i / RING_STEPS) * Math.PI * 2;
      return { x: at.x + Math.cos(a) * RING_RADIUS, y: at.y, z: at.z + Math.sin(a) * RING_RADIUS };
    });
  }
  if (typeof pin.yaw !== 'number' || !Number.isFinite(pin.yaw)) return [];
  const pitch = typeof pin.pitch === 'number' && Number.isFinite(pin.pitch) ? pin.pitch : 0;
  const flat = Math.cos(pitch) * CONE_LENGTH;
  const rise = Math.sin(pitch) * CONE_LENGTH;
  const edge = (yaw: number) => {
    const d = viewerDirection(yaw);
    return { x: at.x + d.x * flat, y: at.y + rise, z: at.z + d.z * flat };
  };
  return [at, edge(pin.yaw - CONE_HALF_ANGLE), edge(pin.yaw), edge(pin.yaw + CONE_HALF_ANGLE)];
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}


/** AIM D-284: how old the newest shot of a place is: up to 30 days fresh, up to 180 days older, then old. */
export type PinAge = 'fresh' | 'older' | 'old';

export function pinAge(takenAt: string | undefined, now: number): PinAge | null {
  const at = takenAt ? Date.parse(takenAt) : NaN;
  if (!Number.isFinite(at)) return null;
  const days = (now - at) / 86_400_000;
  return days <= 30 ? 'fresh' : days <= 180 ? 'older' : 'old';
}
